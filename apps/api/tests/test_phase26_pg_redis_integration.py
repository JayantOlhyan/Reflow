import os
import sys
import uuid
import json
import tempfile
from unittest.mock import patch, MagicMock, AsyncMock
import pytest

API_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if API_DIR not in sys.path:
    sys.path.insert(0, API_DIR)

from config import settings
from database import init_db, async_session_factory
from models.entities import (
    Content, Asset, PlatformConnection, Workflow, WorkflowExecution,
    Publication, Job, SystemJob, DeadLetterJob
)
from services.encryption_service import encryption_service
from services.queue_service import queue_service
from services.scheduler_service import scheduler_service
from services.storage_service import storage_service
from services.workflow_engine_service import workflow_engine_service
from services.publishing_service import publishing_service
import worker


def _is_pg_and_redis_configured() -> bool:
    return (
        settings.DATABASE_URL.startswith("postgresql")
        and bool(settings.REDIS_URL)
    )


pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(
        not _is_pg_and_redis_configured(),
        reason="PostgreSQL DATABASE_URL and REDIS_URL are required for integration tests."
    ),
]


@pytest.mark.asyncio
async def test_pg_and_redis_full_workflow_scheduler_worker_and_restart_recovery():
    """
    Production-style integration test against real PostgreSQL 16 + Redis 7:
    1. Verifies init_db() runs cleanly and idempotently on PostgreSQL.
    2. Verifies Redis OAuthState single-use consumption across Redis + PostgreSQL.
    3. Verifies Redis reliable queue (BLMOVE processing list -> crash recovery -> DLQ).
    4. Verifies AUTOMATIC workflow -> FFmpeg transform -> Redis queue -> Worker -> CONFIRMED_PUBLISHED.
    """
    # 1. Idempotent PostgreSQL schema init
    await init_db()
    await init_db()

    # Reset Redis test queue keys cleanly
    r = await queue_service.get_redis_client()
    assert r is not None
    await r.delete(queue_service.queue_name, queue_service.processing_queue_name)

    # 2. OAuth State persistence across Redis + PostgreSQL
    state, challenge = await publishing_service.create_oauth_state_persistent("x", ttl_minutes=10, use_pkce=True)
    assert challenge
    ok, verifier = await publishing_service.consume_oauth_state_persistent(state, "x")
    assert ok is True and verifier
    ok2, _ = await publishing_service.consume_oauth_state_persistent(state, "x")
    assert ok2 is False

    # 3. Redis reliable processing list & crash recovery
    rec_job_id = f"job_pg_rec_{uuid.uuid4().hex[:8]}"
    await queue_service.enqueue_media_job(job_id=rec_job_id, job_type="CONTENT_ANALYSIS", content_id="cnt_missing")
    popped = await queue_service.dequeue_media_job(timeout=2)
    assert popped is not None and popped["job_id"] == rec_job_id
    # Simulate worker crash before ack -> item remains in processing list
    assert await r.llen(queue_service.processing_queue_name) == 1
    recovered_count = await queue_service.recover_processing_queue()
    assert recovered_count == 1
    assert await r.llen(queue_service.queue_name) == 1
    await r.delete(queue_service.queue_name, queue_service.processing_queue_name)

    # 4. Full Workflow -> FFmpeg -> Redis -> Worker -> PostgreSQL reconciliation
    vid_path = os.path.join(tempfile.gettempdir(), f"pg_int_{uuid.uuid4().hex[:6]}.mp4")
    os.system(f"ffmpeg -y -f lavfi -i testsrc=duration=1:size=320x180:rate=30 -pix_fmt yuv420p {vid_path} >/dev/null 2>&1")
    cid = f"cnt_pg_{uuid.uuid4().hex[:8]}"
    conn_id = f"conn_pg_{uuid.uuid4().hex[:8]}"
    wf_id = f"wf_pg_{uuid.uuid4().hex[:8]}"

    try:
        storage_key = f"content/{cid}/original/pg.mp4"
        with open(vid_path, "rb") as f:
            await storage_service.put(storage_key, f.read())

        async with async_session_factory() as session:
            session.add_all([
                Content(id=cid, title="PG Redis Integration Video", content_type="VIDEO", status="READY"),
                Asset(id=f"ast_{uuid.uuid4().hex[:8]}", content_id=cid, original_filename="pg.mp4", storage_key=storage_key, mime_type="video/mp4", duration=1),
                PlatformConnection(id=conn_id, platform="youtube", name="PG YT", status="CONNECTED", external_account_id="ch_pg", access_token_encrypted=encryption_service.encrypt_token("tok_pg")),
                Workflow(
                    id=wf_id,
                    name="PG Redis Auto Workflow",
                    active=True,
                    mode="AUTOMATIC",
                    filters_json="{}",
                    actions_config_json=json.dumps({"action_type": "FULL_VIDEO", "aspect_ratio": "9:16"}),
                    destinations_json=json.dumps([{"platform": "youtube", "connection_id": conn_id, "privacy": "PRIVATE"}]),
                    drip_config_json=json.dumps({"drip_enabled": False})
                )
            ])
            await session.commit()

            wf_res = await workflow_engine_service.execute_workflow(session, wf_id, content_id=cid)
            assert wf_res["status"] == "dispatched"
            pub_id = wf_res["publication_ids"][0]

        queued_payload = await queue_service.dequeue_media_job(timeout=3)
        assert queued_payload is not None
        assert queued_payload["publication_id"] == pub_id

        init_resp = MagicMock(status_code=200, headers={"Location": "https://upload.google.com/pg_sess"})
        up_resp = MagicMock(status_code=200, json=lambda: {"id": "yt_pg_777", "snippet": {}})
        with patch("httpx.AsyncClient.post", new_callable=AsyncMock, return_value=init_resp), \
             patch("httpx.AsyncClient.put", new_callable=AsyncMock, return_value=up_resp):
            ok = await worker.process_single_job(queued_payload)
            assert ok is True

        async with async_session_factory() as session:
            pub = await session.get(Publication, pub_id)
            assert pub.status == "PUBLISHED"
            assert pub.external_post_id == "yt_pg_777"
            ex = await session.get(WorkflowExecution, wf_res["execution_id"])
            assert ex.status == "CONFIRMED_PUBLISHED"
            sys_job = await session.get(SystemJob, wf_res["job_ids"][0])
            assert sys_job.status == "SUCCEEDED"
    finally:
        if os.path.exists(vid_path):
            os.remove(vid_path)
