# Launchers

Double-click helpers (macOS `.command` files; they also run as plain bash on Linux).
Each one changes to the repo root first and writes a log there.

| Script | What it does | Log |
|---|---|---|
| `start-reflow.command` | Starts the stack with `docker compose up -d` (opens Docker Desktop on macOS if the engine is down). | `.reflow-start.log` |
| `run-smoke-test.command` | Runs the read-only live YouTube smoke test inside the `api` container. Posts nothing. | `.reflow-smoke.log` |
| `run-pilot-upload.command` | Uploads `pilot-upload.mp4` from the repo root to the connected YouTube channel as **PRIVATE**. | `.reflow-pilot.log` |

The first build needs `docker compose up -d --build`; the launcher skips `--build` to keep later starts light.
