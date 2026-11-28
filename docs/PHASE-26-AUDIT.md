# Phase 26 — Production Remediation Audit

**Target Repository:** `https://github.com/JayantOlhyan/Reflow`  
**Base Commit:** `9188298` (`main`, Reflow v1.0.0)  
**Branch:** `phase-26-production-remediation`  

This audit documents every structural, behavioral, API-contract, workflow, and security defect identified in the Reflow codebase prior to Phase 26 remediation.

---

## 1. CI/CD & Dependency Packaging Audit

### 1.1 Failed GitHub Actions Run `38325811523`
- **Symptom:** The `Frontend Build` job failed immediately during `npm ci` inside `apps/web` with npm `EUSAGE`:
  `The npm ci command can only install with an existing package-lock.json or npm-shrinkwrap.json with lockfileVersion >= 1.`
- **Root Cause:**
  1. Root `package.json` declared `"workspaces": ["apps/*", "packages/*"]`, which matched `apps/web` and `packages/typescript-sdk`, yet no root `package-lock.json` existed.
  2. A stale lockfile (`apps/web/package-lock.json`) existed inside the workspace subdirectory. When `.github/workflows/ci.yml` executed `cd apps/web && npm ci`, npm detected the parent monorepo workspace root, ignored the nested `apps/web/package-lock.json`, and failed looking for a root lockfile.
  3. `docker/Dockerfile.web` and `netlify.toml` likewise invoked `npm install` or `npm ci` inconsistently inside `apps/web`, diverging from deterministic workspace builds.

### 1.2 Backend CI & Requirements Gaps
- `apps/api/requirements.txt` omitted `cryptography>=42.0.0`, which `apps/api/services/encryption_service.py` requires for `Fernet` / `PBKDF2HMAC` token encryption.
- `.github/workflows/ci.yml` ran pytest exclusively against in-memory/file SQLite with no PostgreSQL or Redis service containers, masking PostgreSQL DDL transaction aborts and Redis `BLMOVE`/queue bugs.
- `apps/api/pytest.ini` did not declare `integration` or `live` markers to separate mocked/component tests from PostgreSQL+Redis integration tests and manual live credential checks.

---

## 2. Publishing Engine & Connector Audit

### 2.1 Silent Success on `not_implemented` & Missing External IDs
- `apps/api/services/publishing_service.py` previously accepted any dictionary returned by a connector (except when raising an exception) and marked the `Publication` record `status="PUBLISHED"`:
  - `PinterestConnector` (`apps/api/connectors/pinterest.py`) and `ThreadsConnector` (`apps/api/connectors/threads.py`) returned `{"status": "not_implemented", ...}` stubs without raising `NotImplementedError`. The engine recorded those stubs as `PUBLISHED`.
  - No centralized contract validator verified that `status` was genuinely confirmed (`published` / `PUBLISHED`) or that a non-empty provider-issued `external_post_id` existed.
  - Several connectors fabricated synthetic post URLs instead of returning verified provider URLs or querying canonical permalinks (e.g., `InstagramConnector` built `https://www.instagram.com/p/{id}/`; `TikTokConnector` built `https://www.tiktok.com/@creator/video/{publish_id}`).

### 2.2 Silent Video/Image-to-Text Downgrades & Carousel Bug
- `XConnector.publish_video()` (`apps/api/connectors/x_twitter.py`) silently discarded the video file and published a text-only post with `"Note: Video upload requires X Premium/Chunked Media"` while reporting success.
- `publishing_service.py` lacked strict modality validation prior to connector dispatch:
  - Raw `AUDIO` assets were not rejected when targeting video/image/text connectors.
  - `CarouselExport` lookup referenced `format` instead of `export_format` or validated slide/PDF eligibility inconsistently.

### 2.3 Duplicate Publishing, Race Conditions & Reconciliation Gaps
- Multiple publications or rapid retries targeting the same `(connection_id, content_id, variant_id, modality, payload_hash)` lacked duplicate-publication checks and atomic `UPLOADING` state claiming before calling external APIs.
- No remote-state reconciliation (`reconcile_publication`) existed for publications left in `UPLOADING` / `PUBLISHING` after a crash or timeout, or for scheduled/worker-triggered checks.
- `apps/api/routers/v1/publications.py` read `conn.provider` (non-existent attribute on `PlatformConnection`; the column is `conn.platform`) and did not enqueue `PLATFORM_PUBLISH` jobs on immediate publish requests.

### 2.4 Connector-by-Connector Defects Found
1. **YouTube (`youtube.py`):** Implemented resumable upload (`https://www.googleapis.com/upload/youtube/v3/videos`) and OAuth2, but lacked `reconcile_publication()` and explicit HTTP 401/403 vs 429 error differentiation for worker retry classification. Live readiness unverified.
2. **LinkedIn (`linkedin.py`):** Used deprecated `/v2/ugcPosts` and `/v2/assets?action=registerUpload` APIs instead of versioned `/rest/posts` and `/rest/videos` endpoints; OAuth used `/v2/userinfo` without returning canonical LinkedIn post URLs or distinguishing unsupported image/carousel flows clearly. Live readiness unverified.
3. **X / Twitter (`x_twitter.py`):** Still pointed to `twitter.com` / `api.twitter.com/2`, used `code_challenge_method="plain"` instead of S256 PKCE, lacked `reconcile_publication()`, and `publish_video()` silently fell back to text-only publishing. Image/carousel upload unimplemented. Live readiness unverified.
4. **Facebook (`facebook.py`):** Used deprecated `graph.facebook.com/v19.0` and `graph-video.facebook.com` host (deprecated in modern Meta Graph API), posted `file_url=""` without uploading video bytes, returned user-scoped token rather than exchanging/storing Page access tokens (`/{page_id}?fields=access_token`), and lacked `reconcile_publication()`. Live readiness unverified.
5. **Instagram (`instagram.py`):** Used `v19.0`, called `/me/media` instead of `/{ig_user_id}/media`, accepted local storage paths instead of enforcing `PUBLIC_MEDIA_BASE_URL` / `https://` public URLs required by Instagram Graph container API, did not enforce terminal `FINISHED` container status, and fabricated `/p/{id}` URLs instead of fetching `fields=permalink`. Live readiness unverified.
6. **TikTok (`tiktok.py`):** OAuth token extraction unwrapped `data` incorrectly for TikTok v2 response shape, `publish_video()` omitted `source_info` (`FILE_UPLOAD`, chunk sizes), never uploaded binary chunks via `PUT` with `Content-Range`, never polled `/v2/post/publish/status/fetch/`, and fabricated `@creator/video/{publish_id}` URLs. Live readiness unverified.
7. **Pinterest (`pinterest.py`):** Both OAuth exchange and pin publishing were unimplemented placeholders returning `not_implemented`.
8. **Threads (`threads.py`):** Both OAuth exchange and thread publishing were unimplemented placeholders returning `not_implemented`.

---

## 3. Workflow, Scheduler, Queue & Worker Engine Audit

### 3.1 Workflow Engine (`workflow_engine_service.py`)
- **Critical Bug — Automatic workflows did not dispatch publish jobs:** `WorkflowEngineService` created `Publication` rows with `status="QUEUED"` directly instead of creating tracked `Job(type="PLATFORM_PUBLISH")` records and calling `queue_service.enqueue_media_job()`. Publications remained orphaned in `QUEUED` indefinitely in non-drip `AUTOMATIC` mode.
- **Critical Bug — Declared media transforms were skipped:** `AUDIOGRAM`, `AI_CLIPS`, and `FULL_VIDEO` (including FFmpeg reframe and `strip_watermark`) actions were not executed prior to publication creation; only metadata/raw content was forwarded.
- **No Idempotency Keys & Ambiguous Execution States:** `WorkflowExecution` had no stable `idempotency_key` deduplication, no `stage` lifecycle (`CREATED` → `PROCESSING_MEDIA` → `DISPATCHED` → `WAITING_APPROVAL` → terminal), and marked immediate runs `SUCCEEDED` before workers ever ran or confirmed external publication.
- **No Restart Recovery / Reconciliation:** Executions stuck in `RUNNING`/`PROCESSING_MEDIA` or `DISPATCHED` after crashes were never recovered or reconciled against child `Publication` outcomes.
- **Router AttributeError:** `apps/api/routers/v1/workflows.py` referenced `c.duration_seconds` (column on `Asset`/`Clip`, not `Content`).
- **QC Pipeline Variant Path Bug:** `apps/api/services/quality_control_service.py` referenced `media_processor.storage_service.get_real_path(...)` (`MediaService` does not own `.storage_service`), raising `AttributeError` whenever QC ran on a `ContentVariant` or `ClipVariant` generated by a workflow.

### 3.2 Queue, Scheduler & Worker Reliability
- **Queue Service (`queue_service.py`):** Used destructive `BRPOP`/`RPOP` on Redis lists; a worker crash mid-job permanently lost the queued payload from Redis. Also lacked `SystemJob` upsert before DB flush on new jobs and lacked non-retryable failure handling to send permanent errors (`NotImplementedError`, `PermissionError`, `ValueError`) straight to `DeadLetterJob` without futile retries.
- **Worker (`worker.py`):** On failure retry, re-enqueued only `{"publication_id": ...}`, dropping `connection_id`, `content_id`, and `variant_id`. Orphaned `RUNNING` DB recovery similarly dropped payload fields.
- **Scheduler (`scheduler_service.py`, `scheduler.py`) & Health (`health_service.py`):**
  - If `queue_service.enqueue_media_job` failed after transitioning a `Publication` to `QUEUED`, the publication stayed stuck in `QUEUED` forever instead of rolling back to `SCHEDULED`.
  - No recovery loop re-dispatched `QUEUED` publications that lacked an active `Job`.
  - `scheduler.py` did not persist heartbeats cleanly for `health_service.check_scheduler_async()` to read from DB/Redis consistently across containers.

---

## 4. Security, Configuration & Database Migration Audit

- **Hardcoded Fallback Encryption Secret:** `apps/api/services/encryption_service.py` fell back to a default dev secret when `ENCRYPTION_SECRET` was unset or malformed, and lacked `MultiFernet` key-rotation support.
- **Insecure Production Config Defaults:** `apps/api/config.py`, `docker-compose.yml`, and `.env.example` defaulted `POSTGRES_PASSWORD=reflow_password`, `ENCRYPTION_SECRET=reflow_dev_secret_key_change_in_production_32b`, and `CORS_ORIGINS=["*"]`. `validate_secrets()` did not fail fast on insecure database passwords or wildcard CORS in production.
- **Service Environment Drift:** `docker-compose.yml` did not share OAuth client credentials, `ENCRYPTION_SECRET`, `FRONTEND_URL`, or API version settings uniformly across `api`, `worker`, and `scheduler`.
- **In-Memory OAuth State:** OAuth `state` tokens and PKCE code verifiers were not persisted across processes in Redis + PostgreSQL (`oauth_states`), breaking multi-worker/restarted OAuth callbacks and replay protection.
- **Credential Exposure Risk in Logs:** `apps/api/utils/logging.py` did not mask database URL passwords, Google (`ya29.*`), Meta (`EAA*`), Fernet (`gAAAAA*`), Reflow keys (`reflow_live_*`), or `code_verifier` values.
- **PostgreSQL Startup DDL Bug:** `apps/api/database.py::init_db()` ran raw `ALTER TABLE ... ADD COLUMN` statements and caught exceptions; in PostgreSQL, any failing statement inside an open transaction aborts the transaction block and crashes subsequent SQL statements. Dialect-aware `sqlalchemy.inspect` + proper `TIMESTAMP`/`BOOLEAN` types and Alembic migration `002_phase26_remediation.py` were missing.
