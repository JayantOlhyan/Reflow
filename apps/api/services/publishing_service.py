import os
import json
import uuid
import base64
import asyncio
import hashlib
import secrets
from datetime import datetime, timedelta
from typing import Dict, Any, Optional, List, Tuple
from sqlalchemy import select, update
from sqlalchemy.orm import selectinload

from config import settings
from database import async_session_factory
from models.entities import (
    Content, Asset, ContentVariant, Clip, ClipVariant,
    Carousel, CarouselSlide, CarouselExport, PlatformConnection,
    Publication, Job, OAuthState
)
from services.encryption_service import encryption_service
from services.media_service import media_processor
from services.storage_service import storage_service
from services.queue_service import queue_service
from connectors.base import validate_publish_result
from connectors.youtube import youtube_connector, youtube_oauth
from connectors.instagram import instagram_connector, instagram_oauth
from connectors.linkedin import linkedin_connector, linkedin_oauth
from connectors.x_twitter import x_connector, x_oauth
from connectors.facebook import facebook_connector, facebook_oauth
from connectors.tiktok import tiktok_connector, tiktok_oauth
from connectors.pinterest import pinterest_connector, pinterest_oauth
from connectors.threads import threads_connector, threads_oauth
from utils.logging import get_logger, sanitize_log_message

logger = get_logger("PublishingService")

IMAGE_EXTENSIONS = (".png", ".jpg", ".jpeg", ".webp")
VIDEO_EXTENSIONS = (".mp4", ".mov", ".webm", ".mkv")
AUDIO_EXTENSIONS = (".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac")


class PublishingService:
    def __init__(self):
        # Legacy in-memory state store (kept for single-process unit test compatibility)
        self._oauth_states: Dict[str, Tuple[str, datetime]] = {}
        # Per-connection refresh locks to avoid concurrent token refresh stampedes
        self._refresh_locks: Dict[str, asyncio.Lock] = {}

        # Connector registry
        self.connectors = {
            "youtube": youtube_connector,
            "instagram": instagram_connector,
            "linkedin": linkedin_connector,
            "x": x_connector,
            "facebook": facebook_connector,
            "tiktok": tiktok_connector,
            "pinterest": pinterest_connector,
            "threads": threads_connector
        }

        # OAuth provider registry
        self.oauth_providers = {
            "youtube": youtube_oauth,
            "instagram": instagram_oauth,
            "linkedin": linkedin_oauth,
            "x": x_oauth,
            "facebook": facebook_oauth,
            "tiktok": tiktok_oauth,
            "pinterest": pinterest_oauth,
            "threads": threads_oauth
        }

    def get_connector(self, platform: str):
        return self.connectors.get(platform.lower())

    def get_oauth_provider(self, platform: str):
        return self.oauth_providers.get(platform.lower())

    def _get_refresh_lock(self, connection_id: str) -> asyncio.Lock:
        if connection_id not in self._refresh_locks:
            self._refresh_locks[connection_id] = asyncio.Lock()
        return self._refresh_locks[connection_id]

    def _purge_expired_memory_states(self) -> None:
        now = datetime.utcnow()
        expired = [k for k, (_, exp) in self._oauth_states.items() if now > exp]
        for k in expired:
            self._oauth_states.pop(k, None)

    def create_oauth_state(self, platform: str, ttl_minutes: int = 15) -> str:
        """Generates an unpredictable single-use CSRF OAuth state token (sync helper)."""
        self._purge_expired_memory_states()
        state = secrets.token_urlsafe(32)
        expires_at = datetime.utcnow() + timedelta(minutes=ttl_minutes)
        self._oauth_states[state] = (platform.lower(), expires_at)
        return state

    def validate_and_consume_oauth_state(self, state: str, expected_platform: str) -> bool:
        """Validates that an in-memory OAuth state is present, unexpired, and single-use."""
        self._purge_expired_memory_states()
        if not state or state not in self._oauth_states:
            logger.warning("OAuth state rejected: unknown or already consumed.")
            return False

        platform, expires_at = self._oauth_states.pop(state)
        if datetime.utcnow() > expires_at:
            logger.warning("OAuth state rejected: expired.")
            return False

        if platform.lower() != expected_platform.lower():
            logger.warning(f"OAuth state platform mismatch: expected {expected_platform}, got {platform}")
            return False

        return True

    async def create_oauth_state_persistent(
        self,
        platform: str,
        ttl_minutes: int = 15,
        use_pkce: bool = False
    ) -> Tuple[str, Optional[str]]:
        """
        Generates an unpredictable single-use CSRF OAuth state token and optional PKCE verifier,
        persisting it in Redis (when available) and the database OAuthState table.
        Returns (state, code_challenge).
        """
        state = secrets.token_urlsafe(32)
        code_verifier = secrets.token_urlsafe(64) if use_pkce else None
        code_challenge = None
        if code_verifier:
            digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
            code_challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")

        now = datetime.utcnow()
        expires_at = now + timedelta(minutes=ttl_minutes)
        norm_platform = platform.lower()

        # Persist in DB so multi-worker deployments can validate even if Redis restarts
        async with async_session_factory() as session:
            rec = OAuthState(
                state=state,
                platform=norm_platform,
                code_verifier=encryption_service.encrypt_token(code_verifier) if code_verifier else None,
                expires_at=expires_at,
                created_at=now
            )
            session.add(rec)
            await session.commit()

        # Also store in Redis with TTL for fast atomic GETDEL consumption
        try:
            r = await queue_service.get_redis_client()
            if r:
                redis_key = f"reflow:oauth_state:{state}"
                redis_payload = json.dumps({
                    "platform": norm_platform,
                    "code_verifier": code_verifier,
                    "expires_at": expires_at.isoformat()
                })
                await r.setex(redis_key, ttl_minutes * 60, redis_payload)
        except Exception as e:
            logger.warning(f"Redis OAuth state store unavailable; using DB persistence: {e}")

        return state, code_challenge

    async def consume_oauth_state_persistent(
        self,
        state: str,
        expected_platform: str
    ) -> Tuple[bool, Optional[str]]:
        """
        Atomically validates and consumes a single-use OAuth state across Redis and DB.
        Returns (is_valid, code_verifier).
        """
        if not state or not state.strip():
            return False, None

        norm_expected = expected_platform.lower()
        now = datetime.utcnow()

        # 1. Try atomic Redis GETDEL first when Redis is available
        try:
            r = await queue_service.get_redis_client()
            if r:
                redis_key = f"reflow:oauth_state:{state}"
                if hasattr(r, "getdel"):
                    raw = await r.getdel(redis_key)
                else:
                    pipe = r.pipeline()
                    pipe.get(redis_key)
                    pipe.delete(redis_key)
                    res_list = await pipe.execute()
                    raw = res_list[0]
                if raw:
                    data = json.loads(raw)
                    # Also mark consumed in DB
                    async with async_session_factory() as session:
                        await session.execute(
                            update(OAuthState)
                            .where(OAuthState.state == state, OAuthState.consumed_at == None)
                            .values(consumed_at=now)
                        )
                        await session.commit()
                    if data.get("platform") != norm_expected:
                        logger.warning("OAuth state platform mismatch (Redis).")
                        return False, None
                    exp = datetime.fromisoformat(data["expires_at"])
                    if now > exp:
                        logger.warning("OAuth state expired (Redis).")
                        return False, None
                    return True, data.get("code_verifier")
        except Exception as e:
            logger.warning(f"Redis OAuth state lookup fallback to DB: {e}")

        # 2. Atomic conditional DB consumption
        async with async_session_factory() as session:
            claim_res = await session.execute(
                update(OAuthState)
                .where(
                    OAuthState.state == state,
                    OAuthState.consumed_at == None,
                    OAuthState.expires_at >= now
                )
                .values(consumed_at=now)
            )
            if (claim_res.rowcount or 0) == 0:
                await session.rollback()
                logger.warning("OAuth state rejected: unknown, expired, or already consumed.")
                return False, None

            rec = await session.get(OAuthState, state)
            await session.commit()
            if not rec or rec.platform.lower() != norm_expected:
                logger.warning("OAuth state platform mismatch (DB).")
                return False, None

            verifier = encryption_service.decrypt_token(rec.code_verifier) if rec.code_verifier else None
            return True, verifier

    def compute_idempotency_hash(
        self,
        content_id: str,
        variant_id: Optional[str],
        platform_connection_id: str,
        title: str,
        privacy: str
    ) -> str:
        """Computes deterministic SHA-256 hash for publication intent to prevent duplicate posts."""
        raw_key = f"{content_id}:{variant_id or 'none'}:{platform_connection_id}:{title.strip()}:{privacy.upper()}"
        return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()

    async def get_valid_access_token(self, connection: PlatformConnection, session: Any) -> str:
        """
        Retrieves the decrypted access token for a connection, refreshing automatically
        with per-connection concurrency protection if expired or near expiry.
        """
        lock = self._get_refresh_lock(connection.id)
        async with lock:
            # Re-read fresh token state from DB inside the lock
            fresh_conn = await session.get(PlatformConnection, connection.id)
            if fresh_conn:
                connection = fresh_conn

            if not connection.access_token_encrypted:
                connection.status = "REAUTH_REQUIRED"
                await session.commit()
                raise PermissionError("Connection has no credentials. Reauthentication required.")

            access_token = encryption_service.decrypt_token(connection.access_token_encrypted)
            refresh_token = (
                encryption_service.decrypt_token(connection.refresh_token_encrypted)
                if connection.refresh_token_encrypted
                else None
            )

            is_expired = False
            if connection.token_expires_at:
                if datetime.utcnow() >= connection.token_expires_at - timedelta(minutes=5):
                    is_expired = True

            if is_expired:
                if not refresh_token:
                    connection.status = "REAUTH_REQUIRED"
                    await session.commit()
                    raise PermissionError("Access token expired and no refresh token present. Reauthentication required.")

                logger.info(f"Access token for connection {connection.id} ({connection.platform}) is expired. Refreshing token...")
                provider = self.get_oauth_provider(connection.platform)
                if not provider:
                    raise NotImplementedError(f"OAuth provider for platform {connection.platform} is not available.")

                try:
                    token_data = await provider.refresh_token(refresh_token)
                    if not isinstance(token_data, dict) or token_data.get("status") == "not_implemented":
                        raise NotImplementedError(f"Token refresh for {connection.platform} is not implemented.")

                    new_access_token = token_data.get("access_token")
                    if not new_access_token or not isinstance(new_access_token, str):
                        raise ValueError("Provider token refresh response did not return an access_token.")

                    expires_in = int(token_data.get("expires_in") or 3600)
                    new_refresh_token = token_data.get("refresh_token")

                    connection.access_token_encrypted = encryption_service.encrypt_token(new_access_token)
                    if new_refresh_token and isinstance(new_refresh_token, str):
                        connection.refresh_token_encrypted = encryption_service.encrypt_token(new_refresh_token)
                    connection.token_expires_at = datetime.utcnow() + timedelta(seconds=expires_in)
                    connection.status = "CONNECTED"
                    connection.updated_at = datetime.utcnow()
                    await session.commit()
                    return new_access_token
                except NotImplementedError:
                    connection.status = "REAUTH_REQUIRED"
                    await session.commit()
                    raise
                except Exception as e:
                    connection.status = "REAUTH_REQUIRED"
                    await session.commit()
                    safe_err = sanitize_log_message(str(e))
                    logger.error(f"Failed to refresh token for connection {connection.id}: {safe_err}")
                    raise PermissionError(f"Token refresh failed: {safe_err}")

            return access_token

    async def reconcile_publication_state(self, publication_id: str) -> Dict[str, Any]:
        """
        Reconciles an in-flight (UPLOADING/PUBLISHING) publication that already has
        an external_post_id against the remote provider API.
        """
        async with async_session_factory() as session:
            pub_res = await session.execute(
                select(Publication).options(selectinload(Publication.connection)).where(Publication.id == publication_id)
            )
            publication = pub_res.scalar_one_or_none()
            if not publication:
                raise ValueError(f"Publication {publication_id} not found.")

            if publication.status == "PUBLISHED" and publication.external_post_id:
                return {
                    "status": "published",
                    "external_post_id": publication.external_post_id,
                    "external_url": publication.external_url
                }

            if not publication.external_post_id:
                return {"status": publication.status.lower(), "reconciled": False}

            connector = self.get_connector(publication.platform)
            if not connector or not publication.connection:
                return {"status": publication.status.lower(), "reconciled": False}

            access_token = await self.get_valid_access_token(publication.connection, session)
            remote = await connector.reconcile_publication(publication.external_post_id, access_token)
            if not remote:
                return {"status": publication.status.lower(), "reconciled": False}

            remote_status = str(remote.get("status") or "").lower()
            if remote_status == "published":
                validated = validate_publish_result(publication.platform, remote)
                publication.status = "PUBLISHED"
                publication.external_post_id = validated["external_post_id"]
                publication.external_url = validated.get("external_url") or publication.external_url
                publication.published_at = publication.published_at or datetime.utcnow()
                publication.error_code = None
                publication.error_message = None
                publication.updated_at = datetime.utcnow()
                await session.commit()
                return validated
            elif remote_status == "failed":
                publication.status = "FAILED"
                publication.error_code = "PLATFORM_ERROR"
                publication.error_message = sanitize_log_message(remote.get("reason") or "Remote publication failed.")
                publication.failed_at = datetime.utcnow()
                publication.updated_at = datetime.utcnow()
                await session.commit()
                return {"status": "failed", "reason": publication.error_message}

            return remote

    def _detect_modality(self, media_path: Optional[str], carousel_images: List[str], content: Optional[Content]) -> str:
        """Determines exact asset modality without falling back from media to text."""
        if carousel_images:
            return "CAROUSEL"
        if media_path:
            lower = media_path.lower()
            if lower.endswith(IMAGE_EXTENSIONS):
                return "IMAGE"
            if lower.endswith(VIDEO_EXTENSIONS):
                return "VIDEO"
            if lower.endswith(AUDIO_EXTENSIONS):
                return "AUDIO"
            if content and content.content_type in ("IMAGE", "VIDEO", "AUDIO", "PODCAST"):
                return "AUDIO" if content.content_type in ("AUDIO", "PODCAST") else content.content_type
            return "VIDEO"

        if content:
            ct = (content.content_type or "").upper()
            if ct == "TEXT":
                return "TEXT"
            if ct in ("AUDIO", "PODCAST"):
                return "AUDIO"
            if ct in ("VIDEO", "IMAGE", "CAROUSEL"):
                return ct

        return "TEXT"

    async def execute_publication_job(self, publication_id: str) -> Dict[str, Any]:
        """
        Executes publication to the external platform asynchronously from worker:
        1. Validates connection, idempotency duplicates, and governance
        2. Resolves exact media modality (no silent video->text fallback)
        3. Atomically claims UPLOADING state
        4. Calls platform connector and strictly validates provider-confirmed IDs
        5. Persists PUBLISHED only when provider confirmation is valid
        """
        async with async_session_factory() as session:
            pub_res = await session.execute(
                select(Publication).options(selectinload(Publication.connection)).where(Publication.id == publication_id)
            )
            publication = pub_res.scalar_one_or_none()
            if not publication:
                raise ValueError(f"Publication {publication_id} not found.")

            if publication.status == "PUBLISHED":
                if publication.external_post_id:
                    logger.info(f"Publication {publication_id} is already PUBLISHED. Idempotent return.")
                    return {
                        "status": "published",
                        "external_post_id": publication.external_post_id,
                        "external_url": publication.external_url
                    }
                # Guard against corrupted PUBLISHED record lacking external_post_id
                publication.status = "FAILED"
                publication.error_code = "INVALID_PROVIDER_RESPONSE"
                publication.error_message = "Corrupted PUBLISHED state missing external_post_id."
                await session.commit()
                raise ValueError(publication.error_message)

            # Duplicate prevention across separate Publication rows sharing payload hash
            dup_res = await session.execute(
                select(Publication).where(
                    Publication.id != publication.id,
                    Publication.request_payload_hash == publication.request_payload_hash,
                    Publication.platform_connection_id == publication.platform_connection_id,
                    Publication.status == "PUBLISHED",
                    Publication.external_post_id != None
                )
            )
            dup_pub = dup_res.scalars().first()
            if dup_pub:
                logger.info(f"Duplicate publication prevented: {publication.id} matches already published {dup_pub.id}.")
                publication.status = "PUBLISHED"
                publication.external_post_id = dup_pub.external_post_id
                publication.external_url = dup_pub.external_url
                publication.published_at = dup_pub.published_at or datetime.utcnow()
                publication.error_code = None
                publication.error_message = None
                publication.updated_at = datetime.utcnow()
                await session.commit()
                return {
                    "status": "published",
                    "external_post_id": dup_pub.external_post_id,
                    "external_url": dup_pub.external_url,
                    "deduplicated_from": dup_pub.id
                }

            # If an external_post_id was recorded before a crash, reconcile remotely first
            if publication.external_post_id and publication.status in ("UPLOADING", "PUBLISHING", "FAILED", "QUEUED"):
                reconciled = await self.reconcile_publication_state(publication.id)
                if reconciled.get("status") == "published":
                    return reconciled

            # Run Quality Control Validation Pipeline
            from services.quality_control_service import quality_control_service
            qc_result = await quality_control_service.run_pipeline(
                session=session,
                content_id=publication.content_id,
                variant_id=publication.variant_id,
                publication_id=publication.id,
                platform=publication.platform
            )

            if qc_result["status"] == "BLOCKED":
                publication.status = "FAILED"
                publication.error_code = "GOVERNANCE_BLOCKED"
                publication.error_message = "Publishing blocked by governance policy."
                publication.failed_at = datetime.utcnow()
                publication.updated_at = datetime.utcnow()
                await session.commit()
                raise ValueError("Publishing blocked by governance policy.")
            elif qc_result["status"] == "PASS_WITH_WARNINGS":
                logger.info(f"Publication {publication_id} passed Quality Control with advisory warnings.")

            connection = publication.connection
            if not connection or connection.status != "CONNECTED":
                publication.status = "FAILED"
                publication.error_code = "AUTH_ERROR"
                publication.error_message = "Platform connection is missing or not in CONNECTED state."
                publication.failed_at = datetime.utcnow()
                publication.updated_at = datetime.utcnow()
                await session.commit()
                raise PermissionError(publication.error_message)

            connector = self.get_connector(publication.platform)
            if not connector:
                publication.status = "FAILED"
                publication.error_code = "NOT_IMPLEMENTED"
                publication.error_message = f"Platform '{publication.platform}' has no registered connector."
                publication.failed_at = datetime.utcnow()
                publication.updated_at = datetime.utcnow()
                await session.commit()
                raise NotImplementedError(publication.error_message)

            # Get Decrypted Access Token
            try:
                access_token = await self.get_valid_access_token(connection, session)
            except Exception as e:
                publication.status = "REAUTH_REQUIRED"
                publication.error_code = "AUTH_ERROR"
                publication.error_message = sanitize_log_message(str(e))
                publication.updated_at = datetime.utcnow()
                await session.commit()
                raise

            # Resolve Content & Media Path strictly (no silent fallback)
            cnt_res = await session.execute(
                select(Content)
                .options(selectinload(Content.assets))
                .where(Content.id == publication.content_id)
            )
            cnt = cnt_res.scalar_one_or_none()

            media_path: Optional[str] = None
            carousel_images: List[str] = []

            if publication.variant_id:
                var_res = await session.execute(select(ClipVariant).where(ClipVariant.id == publication.variant_id))
                var = var_res.scalar_one_or_none()
                if var:
                    media_path = storage_service.get_real_path(var.storage_key)
                else:
                    cvar_res = await session.execute(select(ContentVariant).where(ContentVariant.id == publication.variant_id))
                    cvar = cvar_res.scalar_one_or_none()
                    if cvar:
                        media_path = storage_service.get_real_path(cvar.storage_key)
                if not media_path or not os.path.exists(media_path):
                    publication.status = "FAILED"
                    publication.error_code = "MEDIA_ERROR"
                    publication.error_message = f"Specified variant '{publication.variant_id}' or its media file is missing."
                    publication.failed_at = datetime.utcnow()
                    publication.updated_at = datetime.utcnow()
                    await session.commit()
                    raise FileNotFoundError(publication.error_message)

            if not media_path:
                car_res = await session.execute(
                    select(Carousel)
                    .options(selectinload(Carousel.exports), selectinload(Carousel.slides))
                    .where(Carousel.content_id == publication.content_id)
                )
                carousel = car_res.scalar_one_or_none()
                if carousel and carousel.exports:
                    png_exports = [e for e in carousel.exports if (getattr(e, "format", None) or "").upper() == "PNG"]
                    for exp in png_exports:
                        p = storage_service.get_real_path(exp.storage_key)
                        if os.path.exists(p):
                            carousel_images.append(p)

            if not media_path and not carousel_images and cnt and cnt.assets:
                media_path = storage_service.get_real_path(cnt.assets[0].storage_key)

            modality = self._detect_modality(media_path, carousel_images, cnt)

            # Verify physical media exists for media modalities
            if modality in ("VIDEO", "IMAGE", "AUDIO"):
                if not media_path or not os.path.exists(media_path):
                    publication.status = "FAILED"
                    publication.error_code = "MEDIA_ERROR"
                    publication.error_message = f"Physical media file missing for {modality} publication: {media_path}"
                    publication.failed_at = datetime.utcnow()
                    publication.updated_at = datetime.utcnow()
                    await session.commit()
                    raise FileNotFoundError(publication.error_message)

                if modality == "VIDEO" and media_path.lower().endswith(VIDEO_EXTENSIONS):
                    try:
                        meta = await media_processor.probe_media(media_path)
                        if not meta.get("codec") and not meta.get("width"):
                            raise ValueError("FFprobe did not find valid video stream in media file.")
                    except Exception as e:
                        publication.status = "FAILED"
                        publication.error_code = "MEDIA_ERROR"
                        publication.error_message = f"Media validation failed: {sanitize_log_message(str(e))}"
                        publication.failed_at = datetime.utcnow()
                        publication.updated_at = datetime.utcnow()
                        await session.commit()
                        raise

            caps = connector.get_capabilities()

            # Reject unsupported modality BEFORE attempting upload (never silently drop media -> text)
            if modality == "AUDIO":
                publication.status = "FAILED"
                publication.error_code = "UNSUPPORTED_MEDIA_TYPE"
                publication.error_message = "Raw audio cannot be published directly; transform it into an audiogram video variant first."
                publication.failed_at = datetime.utcnow()
                publication.updated_at = datetime.utcnow()
                await session.commit()
                raise NotImplementedError(publication.error_message)

            if modality == "VIDEO" and not caps.video_upload:
                publication.status = "FAILED"
                publication.error_code = "UNSUPPORTED_CAPABILITY"
                publication.error_message = f"Platform '{publication.platform}' does not support video_upload."
                publication.failed_at = datetime.utcnow()
                publication.updated_at = datetime.utcnow()
                await session.commit()
                raise NotImplementedError(publication.error_message)

            if modality == "IMAGE" and not caps.image_upload:
                publication.status = "FAILED"
                publication.error_code = "UNSUPPORTED_CAPABILITY"
                publication.error_message = f"Platform '{publication.platform}' does not support image_upload."
                publication.failed_at = datetime.utcnow()
                publication.updated_at = datetime.utcnow()
                await session.commit()
                raise NotImplementedError(publication.error_message)

            if modality == "CAROUSEL" and not caps.carousel_upload:
                publication.status = "FAILED"
                publication.error_code = "UNSUPPORTED_CAPABILITY"
                publication.error_message = f"Platform '{publication.platform}' does not support carousel_upload."
                publication.failed_at = datetime.utcnow()
                publication.updated_at = datetime.utcnow()
                await session.commit()
                raise NotImplementedError(publication.error_message)

            if modality == "TEXT" and not caps.text_post:
                publication.status = "FAILED"
                publication.error_code = "UNSUPPORTED_CAPABILITY"
                publication.error_message = f"Platform '{publication.platform}' does not support text_post."
                publication.failed_at = datetime.utcnow()
                publication.updated_at = datetime.utcnow()
                await session.commit()
                raise NotImplementedError(publication.error_message)

            # Atomically claim UPLOADING status so concurrent workers cannot double-publish
            now_utc = datetime.utcnow()
            claim_stmt = (
                update(Publication)
                .where(
                    Publication.id == publication_id,
                    Publication.status.in_(["QUEUED", "SCHEDULED", "FAILED", "DRAFT", "PUBLISHING"])
                )
                .values(
                    status="UPLOADING",
                    attempt_count=Publication.attempt_count + 1,
                    claimed_at=now_utc,
                    updated_at=now_utc
                )
            )
            claim_res = await session.execute(claim_stmt)
            if (claim_res.rowcount or 0) == 0:
                await session.rollback()
                logger.warning(f"Publication {publication_id} could not be claimed for UPLOADING (likely already active).")
                return {"status": "skipped", "reason": "Publication already uploading or published."}
            await session.commit()
            await session.refresh(publication)

            metadata_payload = {
                "title": publication.title,
                "description": publication.description,
                "caption": publication.description,
                "tags": publication.tags,
                "privacy": publication.privacy,
                "external_account_id": connection.external_account_id
            }

            try:
                if modality == "TEXT":
                    result = await connector.publish_text(metadata=metadata_payload, access_token=access_token)
                elif modality == "CAROUSEL":
                    result = await connector.publish_carousel(image_paths=carousel_images, metadata=metadata_payload, access_token=access_token)
                elif modality == "IMAGE":
                    result = await connector.publish_image(image_path=media_path, metadata=metadata_payload, access_token=access_token)
                elif modality == "VIDEO":
                    result = await connector.publish_video(video_path=media_path, metadata=metadata_payload, access_token=access_token)
                else:
                    raise NotImplementedError(f"Unsupported publication modality '{modality}'.")

                validated = validate_publish_result(publication.platform, result)
                result_status = str(validated.get("status") or "").lower()

                if result_status == "processing":
                    publication.status = "PUBLISHING"
                    publication.external_post_id = validated["external_post_id"]
                    publication.external_url = validated.get("external_url")
                    publication.error_code = None
                    publication.error_message = None
                    publication.claimed_at = None
                    publication.updated_at = datetime.utcnow()
                    await session.commit()
                    logger.info(f"Publication {publication_id} on {publication.platform} is PROCESSING remotely ({publication.external_post_id}).")
                    return validated

                publication.status = "PUBLISHED"
                publication.external_post_id = validated["external_post_id"]
                publication.external_url = validated.get("external_url")
                publication.published_at = datetime.utcnow()
                publication.error_code = None
                publication.error_message = None
                publication.claimed_at = None
                publication.updated_at = datetime.utcnow()
                await session.commit()

                from services.notification_service import notification_service
                await notification_service.create_notification(
                    notification_type="PUBLICATION_SUCCESS",
                    title="Publication Success",
                    message=f"Post published successfully to {publication.platform.upper()}.",
                    severity="SUCCESS",
                    entity_type="publication",
                    entity_id=publication.id
                )

                logger.info(f"Publication {publication_id} on {publication.platform} succeeded -> {publication.external_url or publication.external_post_id}")
                return validated

            except PermissionError as e:
                publication.status = "REAUTH_REQUIRED"
                publication.error_code = "AUTH_ERROR"
                publication.error_message = sanitize_log_message(str(e))
                publication.claimed_at = None
                publication.updated_at = datetime.utcnow()
                await session.commit()

                from services.notification_service import notification_service
                await notification_service.create_notification(
                    notification_type="CONNECTION_EXPIRED",
                    title="Platform Connection Error",
                    message=f"Re-authorization required for {publication.platform.upper()}.",
                    severity="WARNING",
                    entity_type="publication",
                    entity_id=publication.id
                )
                raise
            except ResourceWarning as e:
                publication.status = "FAILED"
                publication.error_code = "RATE_LIMIT"
                publication.error_message = sanitize_log_message(str(e))
                publication.claimed_at = None
                publication.failed_at = datetime.utcnow()
                publication.updated_at = datetime.utcnow()
                await session.commit()

                from services.notification_service import notification_service
                await notification_service.create_notification(
                    notification_type="PUBLICATION_FAILED",
                    title="Publishing Rate Limited",
                    message=f"Rate limit reached on {publication.platform.upper()}.",
                    severity="ERROR",
                    entity_type="publication",
                    entity_id=publication.id
                )
                raise
            except NotImplementedError as e:
                publication.status = "FAILED"
                publication.error_code = "NOT_IMPLEMENTED"
                publication.error_message = sanitize_log_message(str(e))
                publication.claimed_at = None
                publication.failed_at = datetime.utcnow()
                publication.updated_at = datetime.utcnow()
                await session.commit()
                raise
            except Exception as e:
                safe_err = sanitize_log_message(str(e))
                is_invalid_resp = "did not return" in safe_err.lower() or "unconfirmed status" in safe_err.lower() or "invalid" in safe_err.lower()
                publication.status = "FAILED"
                publication.error_code = "INVALID_PROVIDER_RESPONSE" if is_invalid_resp else "PLATFORM_ERROR"
                publication.error_message = safe_err
                publication.claimed_at = None
                publication.failed_at = datetime.utcnow()
                publication.updated_at = datetime.utcnow()
                await session.commit()

                from services.notification_service import notification_service
                await notification_service.create_notification(
                    notification_type="PUBLICATION_FAILED",
                    title="Publishing Failed",
                    message=f"Failed to publish to {publication.platform.upper()}: {safe_err[:100]}",
                    severity="ERROR",
                    entity_type="publication",
                    entity_id=publication.id
                )
                raise


publishing_service = PublishingService()
