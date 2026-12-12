"""
Mock event sender — posts random events to the AI edge API in the real format.

Usage:
  set DEVICE_KEY=demo-device-key-abc123
  set CAMERA_ID=cam_front
  set BASE_URL=http://127.0.0.1:3000
  .venv\\Scripts\\python.exe ..\\mock\\mock_sender.py 20

Arguments:
  count  number of events to send (default 5)
"""
import os, sys, uuid, random, datetime, json
import urllib.request, urllib.error

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3000")
DEVICE_KEY = os.environ.get("DEVICE_KEY", "demo-device-key-abc123")
CAMERA_ID = os.environ.get("CAMERA_ID", "cam_front")
BRANCH_ID = os.environ.get("BRANCH_ID", "")  # set to actual MongoDB branch pk

TYPES = ["after_hours_motion", "crowding", "running", "camera_offline"]


def post(path, body):
    data = json.dumps(body).encode()
    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=data,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {DEVICE_KEY}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        try:
            response = json.loads(e.read())
            detail = response.get("error", response.get("detail", "Request failed"))
            return e.code, {"error": detail} if isinstance(detail, str) else {"error": "Request failed"}
        except (ValueError, UnicodeDecodeError):
            return e.code, {"error": "Request failed"}


def _get_branch_id():
    """Get the branch id by calling /v1/edge/config (the device key knows its branch)."""
    if BRANCH_ID:
        return BRANCH_ID
    req = urllib.request.Request(
        f"{BASE_URL}/v1/edge/config",
        headers={"Authorization": f"Bearer {DEVICE_KEY}"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read())
            branch_id = data.get("branch_id")
            if not branch_id:
                raise RuntimeError("Config response has no branch_id")
            return branch_id
    except (urllib.error.URLError, ValueError) as exc:
        raise RuntimeError("Unable to load edge config; check the backend and device key") from exc


_branch_id_cache = None


def send_event():
    global _branch_id_cache
    if _branch_id_cache is None:
        _branch_id_cache = _get_branch_id()
    eid = str(uuid.uuid4())
    branch_key = _branch_id_cache
    date_str = datetime.datetime.utcnow().strftime("%Y-%m-%d")
    clip_key = f"uploads/{branch_key}/{date_str}/{eid[:8]}.mp4"
    thumb_key = f"uploads/{branch_key}/{date_str}/{eid[:8]}.jpg"

    payload = {
        "event_id": eid,
        "camera_id": CAMERA_ID,
        "type": random.choice(TYPES),
        "confidence": round(random.uniform(0.6, 1.0), 2),
        "occurred_at": datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
        "clip_key": clip_key,
        "thumb_key": thumb_key,
        "duration_s": random.randint(5, 30),
        "meta": {"zone": "entrance", "people": random.randint(1, 4)},
    }
    return post("/v1/edge/events", payload), eid


def main():
    count = int(sys.argv[1]) if len(sys.argv) > 1 else 5
    print(f"Sending {count} mock events to {BASE_URL} …")
    for i in range(count):
        try:
            (status, body), eid = send_event()
        except RuntimeError as exc:
            print(f"  Config failed: {exc}")
            return 1
        print(f"  [{i+1:3d}] {status}  event_id={eid[:8]}…  {body}")
    print("Done.")


if __name__ == "__main__":
    sys.exit(main())
