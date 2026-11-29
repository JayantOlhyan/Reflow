import os
import sys
import uuid
import asyncio
from unittest.mock import patch, AsyncMock, MagicMock
import pytest
from fastapi.testclient import TestClient

API_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if API_DIR not in sys.path:
    sys.path.insert(0, API_DIR)

from main import app
from config import settings, validate_secrets
from database import init_db, async_session_factory
from models.entities import PlatformConnection
from services.encryption_service import EncryptionService, encryption_service
from services.publishing_service import publishing_service
from utils.logging import sanitize_log_message


def test_production_config_rejects_default_secrets_and_passwords():
    old_env = settings.ENVIRONMENT
    old_secret = settings.ENCRYPTION_SECRET
    old_db = settings.DATABASE_URL
    old_cors = settings.CORS_ORIGINS
    try:
        settings.ENVIRONMENT = "production"
        settings.ENCRYPTION_SECRET = "reflow_dev_secret_key_change_in_production_32b"
        with pytest.raises(ValueError, match="CRITICAL SECURITY ERROR"):
            validate_secrets()

        settings.ENCRYPTION_SECRET = "a_very_strong_custom_secret_key_at_least_32_chars"
        settings.DATABASE_URL = "postgresql+asyncpg://reflow:reflow_password@postgres:5432/reflow"
        with pytest.raises(ValueError, match="reflow_password"):
            validate_secrets()

        settings.DATABASE_URL = "postgresql+asyncpg://reflow:strong_pg_pw@postgres:5432/reflow"
        settings.CORS_ORIGINS = ["*"]
        with pytest.raises(ValueError, match="wildcard"):
            validate_secrets()
    finally:
        settings.ENVIRONMENT = old_env
        settings.ENCRYPTION_SECRET = old_secret
        settings.DATABASE_URL = old_db
        settings.CORS_ORIGINS = old_cors


def test_key_rotation_multifernet_and_migration_script():
    """Verifies ENCRYPTION_SECRET_PREVIOUS decryption and safe DB token migration."""
    old_secret = "old_test_encryption_secret_32_bytes_minimum_1"
    new_secret = "new_test_encryption_secret_32_bytes_minimum_2"

    old_svc = EncryptionService(secret=old_secret, previous_secrets="")
    cipher_old = old_svc.encrypt_token("oauth_access_token_xyz")

    # New service with previous key configured must decrypt old ciphertext and encrypt with new key
    rotated_svc = EncryptionService(secret=new_secret, previous_secrets=old_secret)
    assert rotated_svc.decrypt_token(cipher_old) == "oauth_access_token_xyz"
    assert rotated_svc.needs_rotation(cipher_old) is True

    cipher_new = rotated_svc.rotate_token(cipher_old)
    assert rotated_svc.needs_rotation(cipher_new) is False

    # Verify standalone new service without old key can decrypt migrated token
    strict_new_svc = EncryptionService(secret=new_secret, previous_secrets="")
    assert strict_new_svc.decrypt_token(cipher_new) == "oauth_access_token_xyz"


@pytest.mark.asyncio
async def test_rotate_encryption_key_script_roundtrip():
    import tempfile
    from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
    from models.entities import Base

    scripts_dir = os.path.abspath(os.path.join(API_DIR, "..", "..", "scripts"))
    if scripts_dir not in sys.path:
        sys.path.insert(0, scripts_dir)
    import rotate_encryption_key

    old_secret = "script_old_encryption_secret_32_chars_minimum_aa"
    new_secret = "script_new_encryption_secret_32_chars_minimum_bb"
    old_svc = EncryptionService(secret=old_secret, previous_secrets="")
    new_svc = EncryptionService(secret=new_secret, previous_secrets="")

    with tempfile.NamedTemporaryFile(suffix=".db") as tmp_db:
        iso_engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_db.name}")
        iso_factory = async_sessionmaker(iso_engine, class_=AsyncSession, expire_on_commit=False)
        async with iso_engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

        conn_id = f"conn_rot_{uuid.uuid4().hex[:8]}"
        async with iso_factory() as session:
            session.add(PlatformConnection(
                id=conn_id,
                platform="youtube",
                name="Rotate Test",
                status="CONNECTED",
                access_token_encrypted=old_svc.encrypt_token("secret_access_123"),
                refresh_token_encrypted=old_svc.encrypt_token("secret_refresh_456")
            ))
            await session.commit()

        with patch.object(rotate_encryption_key, "async_session_factory", iso_factory), \
             patch.object(rotate_encryption_key, "init_db", new=AsyncMock()):
            dry_stats = await rotate_encryption_key.rotate_credentials(old_secret, new_secret, dry_run=True)
            assert dry_stats["migrated"] == 1
            assert dry_stats["failed"] == 0

            # Confirm DB unchanged after dry-run
            async with iso_factory() as session:
                c = await session.get(PlatformConnection, conn_id)
                assert old_svc.decrypt_token(c.access_token_encrypted) == "secret_access_123"

            real_stats = await rotate_encryption_key.rotate_credentials(old_secret, new_secret, dry_run=False)
            assert real_stats["migrated"] == 1
            assert real_stats["failed"] == 0

            async with iso_factory() as session:
                c = await session.get(PlatformConnection, conn_id)
                assert new_svc.decrypt_token(c.access_token_encrypted) == "secret_access_123"
                assert new_svc.decrypt_token(c.refresh_token_encrypted) == "secret_refresh_456"

        await iso_engine.dispose()


@pytest.mark.asyncio
async def test_persistent_oauth_state_pkce_and_single_use():
    await init_db()
    state, challenge = await publishing_service.create_oauth_state_persistent("x", ttl_minutes=15, use_pkce=True)
    assert state
    assert challenge

    # Wrong platform rejected without consuming or fails validation
    ok_bad, _ = await publishing_service.consume_oauth_state_persistent(state, "youtube")
    assert ok_bad is False

    # Replay after consumption rejected
    state2, _ = await publishing_service.create_oauth_state_persistent("x", ttl_minutes=15, use_pkce=True)
    ok_good, verifier = await publishing_service.consume_oauth_state_persistent(state2, "x")
    assert ok_good is True
    assert verifier and len(verifier) > 20

    ok_replay, _ = await publishing_service.consume_oauth_state_persistent(state2, "x")
    assert ok_replay is False


def test_placeholder_oauth_start_returns_501_and_capabilities_endpoint():
    with TestClient(app) as client:
        res_caps = client.get("/api/platforms/capabilities")
        assert res_caps.status_code == 200
        items = {item["platform"]: item for item in res_caps.json()["items"]}
        assert items["pinterest"]["implementation_status"] == "placeholder"
        assert items["pinterest"]["oauth_implemented"] is False
        assert items["threads"]["implementation_status"] == "placeholder"
        assert items["x"]["capability_statuses"]["video_upload"] == "not_implemented"
        assert all(item["live_verified"] is False for item in items.values())

        res_pin = client.post("/api/connections/pinterest/start")
        assert res_pin.status_code == 501

        res_thr = client.post("/api/connections/threads/start")
        assert res_thr.status_code == 501


def test_log_redaction_masks_tokens_db_passwords_and_verifiers():
    sample = (
        "Failed connecting postgresql+asyncpg://reflow:supersecretpw@postgres:5432/reflow "
        "with Bearer abc.def.ghi, access_token=ya29.a0AfH6SMDsomeverylongtoken12345 "
        "and code_verifier=my_pkce_secret_verifier"
    )
    sanitized = sanitize_log_message(sample)
    assert "supersecretpw" not in sanitized
    assert "abc.def.ghi" not in sanitized
    assert "someverylongtoken12345" not in sanitized
    assert "my_pkce_secret_verifier" not in sanitized
    assert "[REDACTED]" in sanitized
