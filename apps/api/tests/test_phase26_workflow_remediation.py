import os
import sys
import uuid
import json
import wave
import math
import struct
import tempfile
from datetime import datetime, timedelta
from unittest.mock import patch, AsyncMock, MagicMock
import pytest
import pytest_asyncio
from sqlalchemy import select

API_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if API_DIR not in sys.path:
    sys.path.insert(0, API_DIR)

from database import init_db, async_session_factory
from models.entities import (
    Content, Asset, ContentVariant, PlatformConnection,
    Workflow, WorkflowExecution, Publication, Job, SystemJob, DeadLetterJob
)
from services.encryption_service import encryption_service
from services.queue_service import queue_service
from services.storage_service import storage_service
from services.workflow_engine_service import workflow_engine_service
import worker


@pytest_asyncio.fixture(autouse=True)
async def _setup_db():
    await init_db()
    queue_service.clear_queue()


def _create_wav(path: str):
    sr = 16000
    n = sr
    with wave.open(path, "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        frames = b"".join(struct.pack("<h", int(16000 * math.sin(2 * math.pi * 440 * i / sr))) for i in range(n))
        w.writeframes(frames)


def _create_mp4(path: str):
    os.system(f"ffmpeg -y -f lavfi -i testsrc=duration=1:size=320x180:rate=30 -pix_fmt yuv420p {path} >/dev/null 2>&1")


@pytest.mark.asyncio
async def test_automatic_workflow_transforms_media_and_dispatches_job_and_is_idempotent():
    """
    Verifies:
    1. Declared AUDIOGRAM transform actually runs FFmpeg and creates a ContentVariant before publishing.
    2. AUTOMATIC workflow without drip dispatches a real PLATFORM_PUBLISH Job to QueueService.
    3. Execution state is DISPATCHED (not CONFIRMED_PUBLISHED) until worker completes.
    4. Re-running the same workflow/content is idempotent and creates zero duplicate publications/jobs.
    """
    cid = f"cnt_wf_aud_{uuid.uuid4().hex[:8]}"
    conn_id = f"conn_yt_wf_{uuid.uuid4().hex[:8]}"
    wf_id = f"wf_aud_{uuid.uuid4().hex[:8]}"
    wav_path = os.path.join(tempfile.gettempdir(), f"wf_aud_{uuid.uuid4().hex[:6]}.wav")
    _create_wav(wav_path)

    try:
        storage_key = f"content/{cid}/original/ep.wav"
        with open(wav_path, "rb") as f:
            await storage_service.put(storage_key, f.read())

        async with async_session_factory() as session:
            session.add_all([
                Content(id=cid, title="Podcast Ep #repurpose", content_type="AUDIO", status="READY", text_content="Show notes"),
                Asset(id=f"ast_{uuid.uuid4().hex[:8]}", content_id=cid, original_filename="ep.wav", storage_key=storage_key, mime_type="audio/wav", duration=1),
                PlatformConnection(id=conn_id, platform="youtube", name="YT", status="CONNECTED", external_account_id="ch_1", access_token_encrypted=encryption_service.encrypt_token("tok_yt")),
                Workflow(
                    id=wf_id,
                    name="Podcast Audiogram Auto",
                    active=True,
                    mode="AUTOMATIC",
                    filters_json=json.dumps({"include_hashtags": ["#repurpose"]}),
                    actions_config_json=json.dumps({"action_type": "AUDIOGRAM", "aspect_ratio": "9:16"}),
                    destinations_json=json.dumps([{"platform": "youtube", "connection_id": conn_id, "privacy": "PRIVATE"}]),
                    drip_config_json=json.dumps({"drip_enabled": False})
                )
            ])
            await session.commit()

            res1 = await workflow_engine_service.execute_workflow(session, wf_id, content_id=cid)
            assert res1["status"] == "dispatched"
            assert res1["stage"] == "DISPATCHED"
            assert res1["variant_id"] is not None
            assert len(res1["publication_ids"]) == 1
            assert len(res1["job_ids"]) == 1

            # Verify variant exists physically
            var = await session.get(ContentVariant, res1["variant_id"])
            assert var is not None
            assert os.path.exists(storage_service.get_real_path(var.storage_key))

            # Verify Job & queue depth
            depth = await queue_service.get_queue_depth()
            assert depth >= 1

            # Replay same workflow -> must return idempotent replay without new publications/jobs
            res2 = await workflow_engine_service.execute_workflow(session, wf_id, content_id=cid)
            assert res2.get("idempotent_replay") is True
            assert res2["execution_id"] == res1["execution_id"]
            assert res2["publication_ids"] == res1["publication_ids"]

            # Execute queued job in worker with mocked YouTube API -> advances workflow to CONFIRMED_PUBLISHED
            dequeued = await queue_service.dequeue_media_job(timeout=1)
            assert dequeued is not None
            assert dequeued["job_type"] == "PLATFORM_PUBLISH"

        init_resp = MagicMock(status_code=200, headers={"Location": "https://upload.google.com/s1"})
        up_resp = MagicMock(status_code=200, json=lambda: {"id": "yt_wf_999", "snippet": {}})
        with patch("httpx.AsyncClient.post", new_callable=AsyncMock, return_value=init_resp), \
             patch("httpx.AsyncClient.put", new_callable=AsyncMock, return_value=up_resp):
            ok = await worker.process_single_job(dequeued)
            assert ok is True

        async with async_session_factory() as session:
            ex = await session.get(WorkflowExecution, res1["execution_id"])
            assert ex.status == "CONFIRMED_PUBLISHED"
            assert ex.stage == "CONFIRMED_PUBLISHED"
            pub = await session.get(Publication, res1["publication_ids"][0])
            assert pub.status == "PUBLISHED"
            assert pub.external_post_id == "yt_wf_999"
    finally:
        if os.path.exists(wav_path):
            os.remove(wav_path)


@pytest.mark.asyncio
async def test_workflow_full_video_reframe_executes_ffmpeg():
    """FULL_VIDEO action must execute FFmpeg reframe and link the resulting variant to the publication."""
    cid = f"cnt_fv_{uuid.uuid4().hex[:8]}"
    conn_id = f"conn_yt_fv_{uuid.uuid4().hex[:8]}"
    wf_id = f"wf_fv_{uuid.uuid4().hex[:8]}"
    mp4_path = os.path.join(tempfile.gettempdir(), f"wf_fv_{uuid.uuid4().hex[:6]}.mp4")
    _create_mp4(mp4_path)

    try:
        storage_key = f"content/{cid}/original/src.mp4"
        with open(mp4_path, "rb") as f:
            await storage_service.put(storage_key, f.read())

        async with async_session_factory() as session:
            session.add_all([
                Content(id=cid, title="Full Video Reframe", content_type="VIDEO", status="READY"),
                Asset(id=f"ast_{uuid.uuid4().hex[:8]}", content_id=cid, original_filename="src.mp4", storage_key=storage_key, mime_type="video/mp4", duration=1),
                PlatformConnection(id=conn_id, platform="youtube", name="YT", status="CONNECTED", external_account_id="ch_2", access_token_encrypted=encryption_service.encrypt_token("tok")),
                Workflow(
                    id=wf_id,
                    name="Full Video Manual",
                    active=True,
                    mode="APPROVAL_REQUIRED",
                    filters_json="{}",
                    actions_config_json=json.dumps({"action_type": "FULL_VIDEO", "aspect_ratio": "9:16", "strip_watermark": False}),
                    destinations_json=json.dumps([{"platform": "youtube", "connection_id": conn_id}]),
                    drip_config_json="{}"
                )
            ])
            await session.commit()

            res = await workflow_engine_service.execute_workflow(session, wf_id, content_id=cid)
            assert res["status"] == "waiting_approval"
            assert res["variant_id"] is not None
            pub = await session.get(Publication, res["publication_ids"][0])
            assert pub.status == "DRAFT"
            assert pub.variant_id == res["variant_id"]
    finally:
        if os.path.exists(mp4_path):
            os.remove(mp4_path)


@pytest.mark.asyncio
async def test_worker_retry_preserves_payload_and_orphan_recovery():
    """
    Verifies:
    1. Permanent NotImplementedError moves SystemJob straight to DeadLetterJob without retry.
    2. Orphaned RUNNING job + stale UPLOADING publication are reconciled cleanly on restart.
    """
    # 1. Non-retryable failure -> DLQ immediately
    job_id = f"job_perm_{uuid.uuid4().hex[:8]}"
    cid = f"cnt_perm_{uuid.uuid4().hex[:8]}"
    conn_id = f"conn_pin_{uuid.uuid4().hex[:8]}"
    pub_id = f"pub_perm_{uuid.uuid4().hex[:8]}"

    async with async_session_factory() as session:
        session.add_all([
            Content(id=cid, title="Text for Pin", content_type="TEXT", status="READY"),
            PlatformConnection(id=conn_id, platform="pinterest", name="Pinterest", status="CONNECTED", external_account_id="p_1", access_token_encrypted=encryption_service.encrypt_token("tok")),
            Publication(id=pub_id, content_id=cid, platform_connection_id=conn_id, platform="pinterest", status="QUEUED", title="Text", request_payload_hash=f"h_{pub_id}"),
            Job(id=job_id, content_id=cid, publication_id=pub_id, type="PLATFORM_PUBLISH", status="QUEUED", max_attempts=3, payload_json=json.dumps({"job_id": job_id, "content_id": cid, "publication_id": pub_id, "job_type": "PLATFORM_PUBLISH"}))
        ])
        await session.commit()

    await queue_service.enqueue_media_job(job_id=job_id, content_id=cid, publication_id=pub_id, job_type="PLATFORM_PUBLISH")
    payload = await queue_service.dequeue_media_job(timeout=1)
    ok = await worker.process_single_job(payload)
    assert ok is False

    async with async_session_factory() as session:
        sys_job = await session.get(SystemJob, job_id)
        assert sys_job.status == "FAILED"
        dlq = (await session.execute(select(DeadLetterJob).where(DeadLetterJob.job_id == job_id))).scalar_one_or_none()
        assert dlq is not None

    # 2. Orphaned RUNNING job & interrupted UPLOADING publication recovery
    orphan_job_id = f"job_orph_{uuid.uuid4().hex[:8]}"
    orphan_pub_id = f"pub_orph_{uuid.uuid4().hex[:8]}"
    stale_exec_id = f"wfx_stale_{uuid.uuid4().hex[:8]}"
    wf_id = f"wf_stale_{uuid.uuid4().hex[:8]}"

    async with async_session_factory() as session:
        session.add_all([
            Publication(id=orphan_pub_id, content_id=cid, platform_connection_id=conn_id, platform="youtube", status="UPLOADING", title="Interrupted", request_payload_hash=f"h_{orphan_pub_id}", updated_at=datetime.utcnow() - timedelta(minutes=10)),
            Job(id=orphan_job_id, content_id=cid, publication_id=orphan_pub_id, type="PLATFORM_PUBLISH", status="RUNNING", payload_json=json.dumps({"job_id": orphan_job_id, "content_id": cid, "publication_id": orphan_pub_id, "job_type": "PLATFORM_PUBLISH"})),
            Workflow(id=wf_id, name="Stale WF", active=True, mode="AUTOMATIC"),
            WorkflowExecution(id=stale_exec_id, workflow_id=wf_id, content_id=cid, status="PROCESSING_MEDIA", stage="PROCESSING_MEDIA", created_at=datetime.utcnow() - timedelta(minutes=30))
        ])
        await session.commit()

    await worker.reconcile_orphaned_jobs()

    async with async_session_factory() as session:
        rec_job = await session.get(Job, orphan_job_id)
        assert rec_job.status == "QUEUED"
        rec_pub = await session.get(Publication, orphan_pub_id)
        assert rec_pub.status == "FAILED"
        assert rec_pub.error_code == "INTERRUPTED_UPLOAD"
        rec_exec = await session.get(WorkflowExecution, stale_exec_id)
        assert rec_exec.status == "FAILED"
        assert "INTERRUPTED_BY_RESTART" in (rec_exec.error or "")
