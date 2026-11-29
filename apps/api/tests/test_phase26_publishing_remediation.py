import os
import sys
import uuid
import json
import tempfile
from unittest.mock import patch, MagicMock, AsyncMock
import pytest
import pytest_asyncio

API_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if API_DIR not in sys.path:
    sys.path.insert(0, API_DIR)

from config import settings
from database import init_db, async_session_factory
from models.entities import Content, Asset, PlatformConnection, Publication, Carousel, CarouselExport
from services.encryption_service import encryption_service
from services.publishing_service import publishing_service
from services.storage_service import storage_service
from connectors.base import validate_publish_result


@pytest_asyncio.fixture(autouse=True)
async def _setup_db():
    await init_db()


def _create_tiny_mp4() -> str:
    path = os.path.join(tempfile.gettempdir(), f"p26_pub_{uuid.uuid4().hex[:8]}.mp4")
    os.system(f"ffmpeg -y -f lavfi -i testsrc=duration=1:size=320x180:rate=30 -pix_fmt yuv420p {path} >/dev/null 2>&1")
    return path


def _create_tiny_png() -> str:
    import zlib, struct
    path = os.path.join(tempfile.gettempdir(), f"p26_img_{uuid.uuid4().hex[:8]}.png")
    # Minimal 2x2 valid RGBA PNG
    raw = b"\x00" + b"\xff\x00\x00\xff" * 2 + b"\x00" + b"\x00\xff\x00\xff" * 2
    def chunk(tag, data):
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", zlib.crc32(tag + data) & 0xffffffff)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack("!IIBBBBB", 2, 2, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw))
        + chunk(b"IEND", b"")
    )
    with open(path, "wb") as f:
        f.write(png_bytes)
    return path


@pytest.mark.asyncio
async def test_reject_not_implemented_connector_response():
    """Never mark a publication PUBLISHED when connector returns status='not_implemented'."""
    with pytest.raises(NotImplementedError):
        validate_publish_result("pinterest", {"status": "not_implemented", "platform": "pinterest", "operation": "image_upload"})


@pytest.mark.asyncio
async def test_reject_missing_or_fake_external_ids():
    """Rejects missing external_post_id, unknown status, or fabricated TikTok creator URLs."""
    with pytest.raises(ValueError):
        validate_publish_result("youtube", {"status": "published", "external_post_id": ""})
    with pytest.raises(ValueError):
        validate_publish_result("youtube", {"status": "published", "external_post_id": None})
    with pytest.raises(ValueError):
        validate_publish_result("tiktok", {"status": "published", "external_post_id": "123", "external_url": "https://www.tiktok.com/@creator/video/123"})
    with pytest.raises(ValueError):
        validate_publish_result("x", {"status": "queued", "external_post_id": "123"})


@pytest.mark.asyncio
async def test_prevent_video_to_text_silent_fallback_on_x():
    """Publishing a video to X must fail with UNSUPPORTED_CAPABILITY instead of silently posting text."""
    vid_path = _create_tiny_mp4()
    cid = f"cnt_xvid_{uuid.uuid4().hex[:8]}"
    conn_id = f"conn_x_{uuid.uuid4().hex[:8]}"
    pub_id = f"pub_xvid_{uuid.uuid4().hex[:8]}"
    try:
        storage_key = f"content/{cid}/original/video.mp4"
        with open(vid_path, "rb") as f:
            await storage_service.put(storage_key, f.read())

        async with async_session_factory() as session:
            session.add_all([
                Content(id=cid, title="Video for X", content_type="VIDEO", status="READY"),
                Asset(id=f"ast_{uuid.uuid4().hex[:8]}", content_id=cid, original_filename="video.mp4", storage_key=storage_key, mime_type="video/mp4"),
                PlatformConnection(id=conn_id, platform="x", name="X", status="CONNECTED", external_account_id="x_1", access_token_encrypted=encryption_service.encrypt_token("tok")),
                Publication(id=pub_id, content_id=cid, platform_connection_id=conn_id, platform="x", status="QUEUED", title="Video for X", description="Should fail", request_payload_hash=f"h_{pub_id}")
            ])
            await session.commit()

        with patch("httpx.AsyncClient.post", new_callable=AsyncMock) as mock_post:
            with pytest.raises(NotImplementedError):
                await publishing_service.execute_publication_job(pub_id)
            mock_post.assert_not_called()

        async with async_session_factory() as session:
            pub = await session.get(Publication, pub_id)
            assert pub.status == "FAILED"
            assert pub.error_code in ("UNSUPPORTED_CAPABILITY", "NOT_IMPLEMENTED")
            assert pub.external_post_id is None
    finally:
        if os.path.exists(vid_path):
            os.remove(vid_path)


@pytest.mark.asyncio
async def test_placeholder_platforms_cannot_publish():
    """Pinterest and Threads placeholder connectors must fail and never report PUBLISHED."""
    img_path = _create_tiny_png()
    for plat in ("pinterest", "threads"):
        cid = f"cnt_{plat}_{uuid.uuid4().hex[:8]}"
        conn_id = f"conn_{plat}_{uuid.uuid4().hex[:8]}"
        pub_id = f"pub_{plat}_{uuid.uuid4().hex[:8]}"
        storage_key = f"content/{cid}/original/img.png"
        with open(img_path, "rb") as f:
            await storage_service.put(storage_key, f.read())

        async with async_session_factory() as session:
            session.add_all([
                Content(id=cid, title=f"{plat} Image", content_type="IMAGE", status="READY"),
                Asset(id=f"ast_{uuid.uuid4().hex[:8]}", content_id=cid, original_filename="img.png", storage_key=storage_key, mime_type="image/png"),
                PlatformConnection(id=conn_id, platform=plat, name=plat.title(), status="CONNECTED", external_account_id="acc_1", access_token_encrypted=encryption_service.encrypt_token("tok")),
                Publication(id=pub_id, content_id=cid, platform_connection_id=conn_id, platform=plat, status="QUEUED", title="Img", description="Desc", request_payload_hash=f"h_{pub_id}")
            ])
            await session.commit()

        with pytest.raises(NotImplementedError):
            await publishing_service.execute_publication_job(pub_id)

        async with async_session_factory() as session:
            pub = await session.get(Publication, pub_id)
            assert pub.status == "FAILED"
            assert pub.external_post_id is None
    if os.path.exists(img_path):
        os.remove(img_path)


@pytest.mark.asyncio
async def test_tiktok_full_upload_and_status_confirmation():
    """TikTok connector must execute init -> binary PUT -> status/fetch and handle PROCESSING vs PUBLISH_COMPLETE."""
    vid_path = _create_tiny_mp4()
    cid = f"cnt_tt_{uuid.uuid4().hex[:8]}"
    conn_id = f"conn_tt_{uuid.uuid4().hex[:8]}"
    pub_id = f"pub_tt_{uuid.uuid4().hex[:8]}"
    try:
        storage_key = f"content/{cid}/original/tt.mp4"
        with open(vid_path, "rb") as f:
            await storage_service.put(storage_key, f.read())

        async with async_session_factory() as session:
            session.add_all([
                Content(id=cid, title="TT Video", content_type="VIDEO", status="READY"),
                Asset(id=f"ast_{uuid.uuid4().hex[:8]}", content_id=cid, original_filename="tt.mp4", storage_key=storage_key, mime_type="video/mp4"),
                PlatformConnection(id=conn_id, platform="tiktok", name="TikTok", status="CONNECTED", external_account_id="open_1", access_token_encrypted=encryption_service.encrypt_token("tok_tt")),
                Publication(id=pub_id, content_id=cid, platform_connection_id=conn_id, platform="tiktok", status="QUEUED", title="TT Short", description="TT Caption", privacy="PUBLIC", request_payload_hash=f"h_{pub_id}")
            ])
            await session.commit()

        init_resp = MagicMock(status_code=200, json=lambda: {"data": {"publish_id": "v_pub_123", "upload_url": "https://open-upload.tiktokapis.com/up/1"}, "error": {"code": "ok"}})
        put_resp = MagicMock(status_code=201)
        status_proc = MagicMock(status_code=200, json=lambda: {"data": {"status": "PROCESSING_UPLOAD"}, "error": {"code": "ok"}})
        status_done = MagicMock(status_code=200, json=lambda: {"data": {"status": "PUBLISH_COMPLETE", "publicaly_available_post_id": ["73999888777"]}, "error": {"code": "ok"}})

        with patch("httpx.AsyncClient.post", new_callable=AsyncMock) as m_post, \
             patch("httpx.AsyncClient.put", new_callable=AsyncMock) as m_put, \
             patch("asyncio.sleep", new_callable=AsyncMock):
            m_post.side_effect = [init_resp, status_proc, status_done]
            m_put.return_value = put_resp

            res = await publishing_service.execute_publication_job(pub_id)
            assert res["status"] == "published"
            assert res["external_post_id"] == "73999888777"
            assert res["external_url"] is None  # Never fabricated
            assert m_put.await_count == 1
    finally:
        if os.path.exists(vid_path):
            os.remove(vid_path)


@pytest.mark.asyncio
async def test_facebook_video_uploads_binary_and_uses_modern_graph_url():
    """Facebook video upload must send multipart video binary to graph.facebook.com/{version}/{page_id}/videos."""
    vid_path = _create_tiny_mp4()
    cid = f"cnt_fbv_{uuid.uuid4().hex[:8]}"
    conn_id = f"conn_fbv_{uuid.uuid4().hex[:8]}"
    pub_id = f"pub_fbv_{uuid.uuid4().hex[:8]}"
    try:
        storage_key = f"content/{cid}/original/fb.mp4"
        with open(vid_path, "rb") as f:
            await storage_service.put(storage_key, f.read())

        async with async_session_factory() as session:
            session.add_all([
                Content(id=cid, title="FB Video", content_type="VIDEO", status="READY"),
                Asset(id=f"ast_{uuid.uuid4().hex[:8]}", content_id=cid, original_filename="fb.mp4", storage_key=storage_key, mime_type="video/mp4"),
                PlatformConnection(id=conn_id, platform="facebook", name="FB Page", status="CONNECTED", external_account_id="pg_987", access_token_encrypted=encryption_service.encrypt_token("tok_fb")),
                Publication(id=pub_id, content_id=cid, platform_connection_id=conn_id, platform="facebook", status="QUEUED", title="FB Video", description="Desc", request_payload_hash=f"h_{pub_id}")
            ])
            await session.commit()

        fb_resp = MagicMock(status_code=200, json=lambda: {"id": "fb_vid_456"})
        with patch("httpx.AsyncClient.post", new_callable=AsyncMock, return_value=fb_resp) as m_post:
            res = await publishing_service.execute_publication_job(pub_id)
            assert res["external_post_id"] == "fb_vid_456"
            called_url = m_post.call_args.args[0]
            assert f"https://graph.facebook.com/{settings.META_GRAPH_API_VERSION}/pg_987/videos" == called_url
            assert "files" in m_post.call_args.kwargs
    finally:
        if os.path.exists(vid_path):
            os.remove(vid_path)


@pytest.mark.asyncio
async def test_duplicate_prevention_and_remote_reconciliation():
    """Duplicate hash prevents second API call; remote reconciliation confirms PUBLISHING -> PUBLISHED."""
    cid = f"cnt_dup_{uuid.uuid4().hex[:8]}"
    conn_id = f"conn_dup_{uuid.uuid4().hex[:8]}"
    pub1_id = f"pub_dup1_{uuid.uuid4().hex[:8]}"
    pub2_id = f"pub_dup2_{uuid.uuid4().hex[:8]}"
    pub3_id = f"pub_rec_{uuid.uuid4().hex[:8]}"
    shared_hash = f"hash_shared_{uuid.uuid4().hex[:10]}"

    async with async_session_factory() as session:
        session.add_all([
            Content(id=cid, title="Text Post", content_type="TEXT", status="READY", text_content="Hello world"),
            PlatformConnection(id=conn_id, platform="x", name="X", status="CONNECTED", external_account_id="x_acc", access_token_encrypted=encryption_service.encrypt_token("tok_x")),
            Publication(id=pub1_id, content_id=cid, platform_connection_id=conn_id, platform="x", status="PUBLISHED", title="Text", description="Hi", external_post_id="tw_orig_1", external_url="https://x.com/i/status/tw_orig_1", request_payload_hash=shared_hash),
            Publication(id=pub2_id, content_id=cid, platform_connection_id=conn_id, platform="x", status="QUEUED", title="Text", description="Hi", request_payload_hash=shared_hash),
            Publication(id=pub3_id, content_id=cid, platform_connection_id=conn_id, platform="x", status="PUBLISHING", title="Text", description="Rec", external_post_id="tw_rec_2", request_payload_hash=f"hash_rec_{uuid.uuid4().hex[:6]}")
        ])
        await session.commit()

    # Duplicate must NOT call external post
    with patch("httpx.AsyncClient.post", new_callable=AsyncMock) as m_post:
        res_dup = await publishing_service.execute_publication_job(pub2_id)
        m_post.assert_not_called()
        assert res_dup["external_post_id"] == "tw_orig_1"
        assert res_dup["deduplicated_from"] == pub1_id

    # Remote reconciliation transitions PUBLISHING -> PUBLISHED
    rec_resp = MagicMock(status_code=200, json=lambda: {"data": {"id": "tw_rec_2"}})
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=rec_resp):
        res_rec = await publishing_service.reconcile_publication_state(pub3_id)
        assert res_rec["status"] == "published"
        assert res_rec["external_post_id"] == "tw_rec_2"

    async with async_session_factory() as session:
        p3 = await session.get(Publication, pub3_id)
        assert p3.status == "PUBLISHED"
