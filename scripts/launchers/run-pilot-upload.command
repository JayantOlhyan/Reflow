#!/bin/bash
# Pilot: uploads pilot-upload.mp4 to the connected YouTube channel as PRIVATE via Reflow's own API.
cd "$(dirname "$0")/../.." || exit 1
export PATH="$HOME/.docker/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
LOG=".reflow-pilot.log"
{
  echo "=== $(date) pilot upload (PRIVATE) ==="
  docker compose up -d >/dev/null 2>&1   # applies the scheduler health-check fix
  docker compose cp ./pilot-upload.mp4 api:/tmp/pilot-upload.mp4 || { echo "ERROR: copy failed"; exit 1; }
  docker compose exec -T api python - <<'PY'
import json, subprocess, time, urllib.request
B = "http://localhost:8000"
def get(p):
    return json.load(urllib.request.urlopen(B + p))
def post(p, body):
    r = urllib.request.Request(B + p, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method="POST")
    try:
        return json.load(urllib.request.urlopen(r))
    except urllib.error.HTTPError as e:
        print("HTTP", e.code, e.read().decode()[:800]); raise SystemExit(1)
up = subprocess.run(["curl", "-s", "-F", "file=@/tmp/pilot-upload.mp4;type=video/mp4",
                     "-F", "title=Reflow pilot test (private)", B + "/api/content/upload"],
                    capture_output=True, text=True)
content = json.loads(up.stdout); print("content:", content.get("id"), content.get("status"))
conns = get("/api/connections")
items = conns.get("connections") or conns.get("items") or conns.get("data") or conns
yt = [c for c in items if c.get("platform") == "youtube" and c.get("status") == "CONNECTED"]
if not yt: print("ERROR: no connected YouTube account"); raise SystemExit(1)
pub = post("/api/publications", {"content_id": content["id"], "platform_connection_id": yt[0]["id"],
           "title": "Reflow pilot test (private)", "description": "Automated pilot upload from self-hosted Reflow.", "privacy": "PRIVATE"})
pid = pub["id"]; print("publication:", pid, pub.get("status"))
for _ in range(60):
    time.sleep(5)
    p = get(f"/api/publications/{pid}")
    print(time.strftime("%H:%M:%S"), p.get("status"), p.get("error_code") or "", (p.get("error_message") or "")[:300])
    if p.get("status") in ("PUBLISHED", "FAILED", "CANCELLED", "DEAD_LETTER"):
        print("external_post_id:", p.get("external_post_id")); print("external_url:", p.get("external_url")); break
PY
  echo "=== exit code: $? ==="
} 2>&1 | tee "$LOG"
echo; echo "Done. You can close this window."
