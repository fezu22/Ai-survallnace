"""
Firebase Cloud Messaging (FCM HTTP v1) push notifications.

Required env variable:
  FIREBASE_CREDENTIALS_JSON  — path to the service account JSON file, or the JSON string itself.

Call send_push_to_branch(branch, event) after a new event is created in edge_events view.
"""
import json
import logging
import os

logger = logging.getLogger(__name__)

EVENT_LABELS = {
    "after_hours_motion": "After-hours motion",
    "crowding": "Crowding detected",
    "running": "Running detected",
    "camera_offline": "Camera offline",
    "unusual_movement": "Unusual movement",
    "fight": "Fight detected",
    "fall": "Fall detected",
    "robbery": "Robbery detected",
    "suspicious_behaviour": "Suspicious behaviour",
    "forced_entry": "Forced entry",
    "customer_wait_over": "Customer wait over limit",
    "queue_over_limit": "Queue over limit",
    "cash_drawer_no_sale": "Cash drawer, no sale",
    "fire": "Fire detected",
    "smoke": "Smoke detected",
    "camera_tamper": "Camera tamper",
}


def _get_credentials():
    raw = os.environ.get("FIREBASE_CREDENTIALS_JSON", "")
    if not raw:
        return None
    if raw.strip().startswith("{"):
        return json.loads(raw)
    # treat as file path
    try:
        with open(raw) as f:
            return json.load(f)
    except Exception:
        logger.warning("FIREBASE_CREDENTIALS_JSON file not readable.")
        return None


def _get_access_token(creds: dict) -> str:
    """Exchange a service account JSON for a short-lived OAuth2 token."""
    import time
    import urllib.request
    try:
        import jwt as pyjwt
    except ImportError:
        logger.warning("PyJWT not installed; push notifications disabled.")
        return ""

    now = int(time.time())
    claim = {
        "iss": creds["client_email"],
        "scope": "https://www.googleapis.com/auth/firebase.messaging",
        "aud": "https://oauth2.googleapis.com/token",
        "iat": now,
        "exp": now + 3600,
    }
    signed = pyjwt.encode(claim, creds["private_key"], algorithm="RS256")

    body = (
        f"grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer"
        f"&assertion={signed}"
    ).encode()
    req = urllib.request.Request(
        "https://oauth2.googleapis.com/token",
        data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read())["access_token"]


def send_push_to_branch(branch, event):
    """
    Send a push notification to all users of this branch.
    Silently skips if FIREBASE_CREDENTIALS_JSON is not set.
    """
    from .models import PushToken, UserBranch

    creds = _get_credentials()
    if not creds:
        return

    # Collect tokens for users who can see this branch
    user_ids = list(
        UserBranch.objects.filter(branch=branch).values_list("user_id", flat=True)
    )
    # Also include owners (they don't have UserBranch rows but see all client branches)
    from .models import User
    owner_ids = list(
        User.objects.filter(client=branch.client, role="owner", is_active=True).values_list("pk", flat=True)
    )
    all_user_ids = list(set(user_ids + owner_ids))
    if not all_user_ids:
        return

    tokens = list(
        PushToken.objects.filter(user_id__in=all_user_ids).values_list("token", flat=True)
    )
    if not tokens:
        return

    try:
        access_token = _get_access_token(creds)
    except Exception as e:
        logger.error("FCM token fetch failed: %s", e)
        return

    project_id = creds.get("project_id", "")
    url = f"https://fcm.googleapis.com/v1/projects/{project_id}/messages:send"

    title = EVENT_LABELS.get(event.type, event.type)
    body_text = f"{event.camera.name} · {branch.name}"

    import urllib.request, urllib.error
    for token in tokens:
        payload = json.dumps({
            "message": {
                "token": token,
                "notification": {"title": title, "body": body_text},
                "data": {
                    "event_id": str(event.event_id),
                    "type": event.type,
                },
            }
        }).encode()
        req = urllib.request.Request(
            url,
            data=payload,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=8):
                pass
        except urllib.error.HTTPError as e:
            if e.code == 404:
                # Token no longer valid — remove it
                PushToken.objects.filter(token=token).delete()
            else:
                logger.warning("FCM send failed for token …%s: HTTP %s", token[-8:], e.code)
        except Exception as e:
            logger.warning("FCM send error: %s", e)
