import os
import pytest

pytestmark = [
    pytest.mark.live,
    pytest.mark.skipif(
        os.environ.get("REFLOW_RUN_LIVE_TESTS") != "1",
        reason="Live platform verification requires REFLOW_RUN_LIVE_TESTS=1 and real platform OAuth credentials."
    ),
]


@pytest.mark.asyncio
async def test_live_youtube_profile_read_smoke():
    """Smoke check verifying a real stored YouTube connection can query channels/me without modifying content."""
    from sqlalchemy import select
    from database import async_session_factory, init_db
    from models.entities import PlatformConnection
    from services.publishing_service import publishing_service

    await init_db()
    async with async_session_factory() as session:
        res = await session.execute(
            select(PlatformConnection).where(
                PlatformConnection.platform == "youtube",
                PlatformConnection.status == "CONNECTED"
            )
        )
        conn = res.scalars().first()
        if not conn:
            pytest.skip("No CONNECTED YouTube PlatformConnection present.")
        token = await publishing_service.get_valid_access_token(conn, session)
        info = await publishing_service.get_oauth_provider("youtube").fetch_account_info(token)
        assert info.get("external_account_id")
