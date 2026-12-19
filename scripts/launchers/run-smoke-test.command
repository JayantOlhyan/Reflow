#!/bin/bash
# Runs Reflow's live YouTube smoke test (read-only: fetches channel info, uploads nothing).
cd "$(dirname "$0")/../.." || exit 1
export PATH="$HOME/.docker/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
LOG=".reflow-smoke.log"
{
  echo "=== $(date) live smoke test ==="
  docker compose exec -T api pip install -q pytest pytest-asyncio 2>&1 | tail -3
  docker compose exec -T -e REFLOW_RUN_LIVE_TESTS=1 api python -m pytest -v -m live tests/live/ -p no:cacheprovider
  echo "=== exit code: $? ==="
} 2>&1 | tee "$LOG"
echo; echo "Done. You can close this window."
