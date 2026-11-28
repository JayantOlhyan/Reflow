# Live Platform Verification Tests (Manual Only)

Tests in this directory exercise **real external platform APIs** using real OAuth tokens and real accounts.
They are explicitly excluded from CI (`pytest -m "not live"`) and skipped locally unless:

1. `REFLOW_RUN_LIVE_TESTS=1` is exported in the shell.
2. Real credentials and connected `PlatformConnection` records exist in the target database.

Never fabricate live test passes or external URLs. Any platform not tested here with real credentials
remains `live_verified = False`.

Example invocation:
```bash
REFLOW_RUN_LIVE_TESTS=1 pytest -v -m live apps/api/tests/live/
```
