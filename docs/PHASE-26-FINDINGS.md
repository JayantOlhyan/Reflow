# Phase 26 — Remediation Findings & Platform Capability Matrix

This document summarizes root causes, architectural fixes implemented in Phase 26, verified 2026 platform API contracts, missing features requiring future work, and the credential key-rotation procedure.

---

## 1. Summary of Remediations Implemented

### 1.1 CI/CD & Monorepo Workspaces
- **Consolidated npm lockfile:** Removed stale `apps/web/package-lock.json`, configured root `package.json` with `"workspaces": ["apps/web", "packages/typescript-sdk"]`, added root `typecheck` script, and generated a unified root `package-lock.json`.
- **Aligned Docker, Netlify, Local & GitHub Actions:** Updated `docker/Dockerfile.web` and `netlify.toml` to install from the monorepo root lockfile (`npm ci --workspace=web --include-workspace-root`).
- **Expanded `.github/workflows/ci.yml`:** Added deterministic jobs for:
  1. `Backend Pytest Suite` (SQLite component & regression tests, excluding `integration`/`live` markers).
  2. `Backend PostgreSQL & Redis Integration` (PostgreSQL 16 + Redis 7 service containers executing `pytest -m integration` + `alembic` schema verification).
  3. `Frontend Build & Type Check` (`npm ci`, `npm run typecheck`, `npm run build`, `npm run build --workspace=@reflow/sdk`).
  4. `Docker Compose Build Verification` (`docker compose build api worker scheduler web` with explicit non-default build/env values).

### 1.2 Publishing Engine Hardening
- **Strict Connector Output Contract (`apps/api/connectors/base.py::validate_publish_result`):**
  - Rejects `status == "not_implemented"` (`NotImplementedError`).
  - Requires confirmed status (`published` / `PUBLISHED`) and non-empty `external_post_id`.
  - Rejects known fabricated placeholder URL patterns (e.g., `/@creator/video/`).
- **No Silent Media-to-Text Fallback (`apps/api/services/publishing_service.py`):**
  - `_detect_modality()` inspects the linked `Content`, `Asset`, `ContentVariant`, `ClipVariant`, or `CarouselExport` (`export_format`) and refuses to downgrade `VIDEO`, `IMAGE`, or `CAROUSEL` publications to `text_post`.
  - Rejects raw `AUDIO` publishing with an explicit `ValueError` directing users to generate an Audiogram video variant first.
- **Concurrency, Duplicate Prevention & Reconciliation:**
  - Computes a deterministic `request_payload_hash` and blocks duplicate active or already-published dispatches sharing `(connection_id, content_id, modality, payload_hash)`.
  - Atomically claims `QUEUED`/`SCHEDULED` → `UPLOADING` with optimistic row-version/state guards before invoking remote APIs.
  - Added `reconcile_publication()` support on connectors and `reconcile_publication_state()` in `publishing_service.py`.
  - Fixed `apps/api/routers/v1/publications.py` (`conn.platform` lookup and `PLATFORM_PUBLISH` job enqueueing).

### 1.3 Workflow, Scheduler, Queue & Worker Reliability
- **Staged Execution Lifecycle (`apps/api/services/workflow_engine_service.py`):**
  - Tracks `WorkflowExecution.stage` explicitly: `CREATED` → `PROCESSING_MEDIA` → `DISPATCHED` (or `WAITING_APPROVAL`) → `CONFIRMED_PUBLISHED` / `PARTIALLY_PUBLISHED` / `FAILED`.
  - Persists deterministic `idempotency_key` (`sha256(workflow_id:content_id:trigger_event:rule_hash)`) to block duplicate runs without blocking legitimate re-runs when content/rule changes.
  - Executes declared media actions (`AUDIOGRAM`, `AI_CLIPS`, `FULL_VIDEO` with `strip_watermark` + FFmpeg aspect-ratio reframing) prior to publication creation.
  - Fixes `quality_control_service.py` to resolve `ContentVariant` / `ClipVariant` storage paths via `storage_service` and upgrade `content_type` to `VIDEO` for audiogram variants.
  - Dispatches real `Job(type="PLATFORM_PUBLISH")` records via `queue_service.enqueue_media_job()` for immediate `AUTOMATIC` workflows.
- **Reliable Queue & Restart Recovery:**
  - `queue_service.py` uses Redis `BLMOVE` (`queue -> processing`) with `recover_processing_queue()` on worker startup, upserts `SystemJob` reliably, and routes non-retryable failures (`NotImplementedError`, `PermissionError`, `ValueError`) straight to `DeadLetterJob`.
  - `worker.py` preserves full payload fields across retries/orphan recovery, reconciles stalled `WorkflowExecution` / `Job` / `Publication` states (`reconcile_orphaned_jobs`), and skips re-publishing already confirmed posts.
  - `scheduler_service.py` rolls `Publication` back to `SCHEDULED` if queue enqueueing fails, recovers orphaned `QUEUED` publications lacking a `Job`, and runs `recover_stale_executions()` + `reconcile_workflow_executions()`.

### 1.4 Security, Env Alignment & Key Rotation
- Removed insecure hardcoded encryption fallback in `encryption_service.py`; added `MultiFernet` support via `ENCRYPTION_SECRET_PREVIOUS`.
- Added safe key-rotation script [`scripts/rotate_encryption_key.py`](../scripts/rotate_encryption_key.py) (`--dry-run` + transactional re-encryption).
- Updated `config.py::validate_secrets()` to reject default `ENCRYPTION_SECRET`, `reflow_password` in `DATABASE_URL`, and `*` in `CORS_ORIGINS` when `ENVIRONMENT=production`.
- Shared a common `&backend-env` anchor across `api`, `worker`, and `scheduler` in `docker-compose.yml` (requiring `ENCRYPTION_SECRET` and `POSTGRES_PASSWORD` via `:?`).
- Persisted OAuth state + PKCE verifiers across Redis and DB `oauth_states` table (`create_oauth_state_persistent` / `consume_oauth_state_persistent`).
- Added per-connection `asyncio.Lock` around token refresh + rotated refresh token persistence.
- Expanded `utils/logging.py` regex patterns to scrub DB credentials, bearer/OAuth tokens, Fernet ciphertexts, API keys, and `code_verifier` before logging or persisting `error_message`.

---

## 2. Platform Capability Matrix (Post-Phase 26)

> [!IMPORTANT]
> **All 8 platforms currently have `live_verified = false`.** Live OAuth and publishing require valid developer app credentials, approved scopes/app review, and manual testing against real accounts using `apps/api/tests/live/test_live_platform_smoke.py`.

| Platform | Status | OAuth | Text Post | Video Upload | Image Upload | Carousel Upload | Reconcile | Live Verified | Verified API / Spec | Missing Features & Known Limitations |
|---|---|---|---|---|---|---|---|---|---|---|
| **YouTube** | `implemented` | Yes (Google OAuth2) | No | Yes (Resumable v3) | No | No | Yes (`videos?part=status`) | **No** | YouTube Data API v3 | No community/text posts (API limitation); requires verified project quota & real channel testing |
| **LinkedIn** | `partial` | Yes (OAuth2 + OIDC) | Yes (`/rest/posts`) | Yes (`/rest/videos`) | **No** | **No** | Yes (`GET /rest/posts/{urn}`) | **No** | LinkedIn REST API (`Linkedin-Version: 202601`) | Image/document/carousel upload via `/rest/images` & `/rest/documents` not yet implemented; Organization Page posting selector not yet built |
| **X (Twitter)** | `partial` | Yes (OAuth2 PKCE `S256`) | Yes (`POST /2/tweets`) | **No** | **No** | **No** | Yes (`GET /2/tweets/{id}`) | **No** | X API v2 (`x.com`, `api.x.com/2`) | Chunked media upload (`POST /2/media/upload` + `media.write` scope) not yet implemented; no silent text fallback on video/image |
| **Facebook** | `partial` | Yes (Meta OAuth) | Yes (`/{page_id}/feed`) | Yes (`/{page_id}/videos`) | **No** | **No** | Yes (`GET /{post_id}`) | **No** | Meta Graph API `v25.0` | Page access token now fetched in `fetch_account_info`, but multi-page selector UI and photo/carousel album upload are not implemented |
| **Instagram** | `partial` | Yes (Meta OAuth) | No | Conditional (`PUBLIC_MEDIA_BASE_URL=https://...`) | Conditional (`PUBLIC_MEDIA_BASE_URL=https://...`) | **No** | Yes (`GET /{id}?fields=permalink`) | **No** | Instagram Graph API `v25.0` | Video/image containers require a publicly reachable HTTPS media URL (`PUBLIC_MEDIA_BASE_URL`); carousel children publishing (`CAROUSEL` container) and multi-IG-account picker not implemented |
| **TikTok** | `partial` | Yes (TikTok v2 OAuth) | No | Yes (v2 `FILE_UPLOAD` + `PUT` + `/status/fetch/`) | **No** | **No** | Yes (`/v2/post/publish/status/fetch/`) | **No** | TikTok Content Posting API v2 | Photo/carousel mode, creator privacy-level query (`creator_info/query`), and canonical URL lookup (unaudited accounts may only expose `publish_id`) need live validation |
| **Pinterest** | `placeholder` | **No** | No | **No** | **No** | **No** | **No** | **No** | Pinterest API v5 (target) | Stub only (`oauth_implemented=False`); returns HTTP `501` on `/start` and `NotImplementedError` on publish; needs OAuth v5, Board selector, and Pin creation |
| **Threads** | `placeholder` | **No** | **No** | **No** | **No** | **No** | **No** | **No** | Threads Graph API v1.0 (target) | Stub only (`oauth_implemented=False`); returns HTTP `501` on `/start` and `NotImplementedError` on publish; needs OAuth, container publish, and permalink lookup |

---

## 3. Obsolete vs. Current Official API Endpoints

| Platform | Previous Endpoint / Version | Updated Contract in Phase 26 | Reference Notes |
|---|---|---|---|
| **Meta / Facebook / Instagram** | `graph.facebook.com/v19.0`, `graph-video.facebook.com` | `graph.facebook.com/{META_GRAPH_API_VERSION}` (default `v25.0`) | Graph API `v19.0` sunset May 21, 2026; video uploads use `graph.facebook.com/{v}/{page_id}/videos` |
| **Instagram Container Flow** | `/me/media`, unverified poll completion, fabricated `/p/{id}` | `/{ig_user_id}/media`, strict `status_code=FINISHED`, `GET /{id}?fields=permalink` | Requires public HTTPS `video_url`/`image_url` (`PUBLIC_MEDIA_BASE_URL`) |
| **LinkedIn** | `/v2/ugcPosts`, `/v2/assets?action=registerUpload` | `POST /rest/posts` + `Linkedin-Version: 202601` + `x-restli-id`; `/rest/videos?action=initializeUpload` & `finalizeUpload` | `/v2/ugcPosts` deprecated by LinkedIn Marketing/Community Management APIs |
| **X (Twitter)** | `twitter.com` / `api.twitter.com/2`, `code_challenge_method=plain`, fake `publish_video` text fallback | `https://x.com/i/oauth2/authorize`, `https://api.x.com/2/oauth2/token`, PKCE `S256`, text-only (`video_upload` disabled) | Media uploads require `media.write` scope and X API v2 chunked media endpoints (unimplemented → blocked cleanly) |
| **TikTok** | Missing `source_info`, no binary chunk PUT, no status polling, fabricated creator URL | `source_info` (`FILE_UPLOAD`), binary `PUT` with `Content-Range`, `/v2/post/publish/status/fetch/` until `PUBLISH_COMPLETE` | External confirmation relies on `status_fetch` (`publicaly_available_post_id` if present, else `publish_id` without fake URL) |

---

## 4. Safe Credential Key Rotation Migration Procedure

Because encrypted OAuth tokens live in `platform_connections.access_token_encrypted` and `refresh_token_encrypted`, rotating `ENCRYPTION_SECRET` directly without migration would render existing connections unreadable.

1. Set the new key alongside the old key using `ENCRYPTION_SECRET_PREVIOUS` (`MultiFernet` automatically decrypts with either key and encrypts new writes with the primary `ENCRYPTION_SECRET`).
2. Run a dry-run check first:
   ```bash
   OLD_ENCRYPTION_SECRET="<current-32+-char-secret>" \
   NEW_ENCRYPTION_SECRET="<new-32+-char-secret>" \
   DATABASE_URL="<postgres-url>" \
   python scripts/rotate_encryption_key.py --dry-run
   ```
3. Execute the transactional migration:
   ```bash
   OLD_ENCRYPTION_SECRET="<current-32+-char-secret>" \
   NEW_ENCRYPTION_SECRET="<new-32+-char-secret>" \
   DATABASE_URL="<postgres-url>" \
   python scripts/rotate_encryption_key.py
   ```
   Every record is decrypted, re-encrypted, and verified via round-trip decryption before committing; any single error rolls back the entire transaction.
4. Update `.env` / deployment secrets so `ENCRYPTION_SECRET=<new-secret>`, restart services (`api`, `worker`, `scheduler`), verify connections operate cleanly, and remove `ENCRYPTION_SECRET_PREVIOUS` once cutover is confirmed.
