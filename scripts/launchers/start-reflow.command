#!/bin/bash
# Starts Reflow locally with Docker Compose. Double-click to run.
cd "$(dirname "$0")/../.." || exit 1
LOG=".reflow-start.log"
export PATH="$HOME/.docker/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
{
  echo "=== $(date) starting Reflow ==="
  if ! docker info >/dev/null 2>&1; then
    echo "Docker engine not running yet; opening Docker Desktop..."
    open -a Docker
    for i in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 3; done
  fi
  docker info >/dev/null 2>&1 || { echo "ERROR: Docker engine did not start"; exit 1; }
  docker --version; docker compose version
  docker compose up -d
  echo "=== exit code: $? ==="
  docker compose ps
} 2>&1 | tee "$LOG"
echo
echo "Done. You can close this window."
