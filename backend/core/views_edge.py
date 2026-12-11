"""
AI edge API — used only by the AI service (edge device / cloud worker).

Base path: /v1/edge
Auth: Authorization: Bearer <device key>  (key stored as SHA-256 hash)
"""
import hashlib
import os
import uuid as _uuid
from datetime import datetime, timezone

from django.utils import timezone as dj_tz
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, authentication_classes
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .models import (
    Camera, CameraStatusHistory, Clip, DeviceKey, Event, Feedback, Zone,
)
from .serializers import EdgeEventSerializer, EdgeHeartbeatSerializer, EdgeUploadSerializer


# ---------------------------------------------------------------------------
# Device-key authentication
# ---------------------------------------------------------------------------

class DeviceKeyAuthentication(BaseAuthentication):
    def authenticate(self, request):
        auth = request.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return None
        raw_key = auth[7:]
        key_hash = hashlib.sha256(raw_key.encode()).hexdigest()
        try:
            dk = DeviceKey.objects.select_related("branch").get(
                key_hash=key_hash, is_active=True
            )
        except DeviceKey.DoesNotExist:
            raise AuthenticationFailed("Invalid or inactive device key.")
        dk.last_used_at = dj_tz.now()
        dk.save(update_fields=["last_used_at"])
        return (dk, None)  # (user, auth) — here "user" is the DeviceKey

    def authenticate_header(self, request):
        return "Bearer"


class IsDeviceKey(BasePermission):
    def has_permission(self, request, view):
        return isinstance(request.user, DeviceKey)


# ---------------------------------------------------------------------------
# GET /v1/edge/config
# ---------------------------------------------------------------------------

def camera_rtsp_url(camera):
    from .encryption import decrypt_rtsp
    return decrypt_rtsp(camera.rtsp_url_encrypted)


@api_view(["GET"])
@authentication_classes([DeviceKeyAuthentication])
@permission_classes([IsDeviceKey])
def edge_config(request):
    dk: DeviceKey = request.user
    branch = dk.branch

    cameras = Camera.objects.filter(branch=branch, enabled=True)
    cam_data = []
    for cam in cameras:
        zones = [{"name": z.name, "type": z.type, "polygon": z.polygon} for z in Zone.objects.filter(camera=cam)]
        cam_data.append({
            "camera_id": cam.camera_key,
            "name": cam.name,
            "rtsp_url": camera_rtsp_url(cam),
            "zones": zones,
        })

    return Response({
        "branch_id": str(branch.pk),
        "rules": {
            "after_hours_start": branch.after_hours_start.isoformat(),
            "after_hours_end": branch.after_hours_end.isoformat(),
            "crowd_limit": branch.crowd_limit,
            "running_enabled": branch.running_enabled,
        },
        "cameras": cam_data,
    })


# ---------------------------------------------------------------------------
# POST /v1/edge/heartbeat
# ---------------------------------------------------------------------------

@api_view(["POST"])
@authentication_classes([DeviceKeyAuthentication])
@permission_classes([IsDeviceKey])
def edge_heartbeat(request):
    dk: DeviceKey = request.user
    ser = EdgeHeartbeatSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    d = ser.validated_data

    now = dj_tz.now()
    for cam_status in d.get("cameras", []):
        try:
            cam = Camera.objects.get(branch=dk.branch, camera_key=cam_status["camera_id"])
        except Camera.DoesNotExist:
            continue
        new_status = cam_status["status"]
        if cam.status != new_status:
            CameraStatusHistory.objects.create(camera=cam, status=new_status)
        cam.status = new_status
        cam.last_seen = now
        cam.save(update_fields=["status", "last_seen"])

    return Response({"ok": True})


# ---------------------------------------------------------------------------
# POST /v1/edge/uploads
# ---------------------------------------------------------------------------

@api_view(["POST"])
@authentication_classes([DeviceKeyAuthentication])
@permission_classes([IsDeviceKey])
def edge_uploads(request):
    dk: DeviceKey = request.user
    ser = EdgeUploadSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    d = ser.validated_data

    branch_id = str(dk.branch.pk)
    date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    file_id = str(_uuid.uuid4())[:8]
    ext = "mp4" if d["kind"] == "clip" else "jpg"
    storage_key = f"uploads/{branch_id}/{date_str}/{file_id}.{ext}"

    r2 = os.environ.get("R2_ENDPOINT", "")
    if r2:
        import boto3
        s3 = boto3.client(
            "s3",
            endpoint_url=r2,
            aws_access_key_id=os.environ.get("R2_ACCESS_KEY"),
            aws_secret_access_key=os.environ.get("R2_SECRET_KEY"),
        )
        upload_url = s3.generate_presigned_url(
            "put_object",
            Params={
                "Bucket": os.environ.get("R2_BUCKET", "surveillance"),
                "Key": storage_key,
                "ContentType": d["content_type"],
            },
            ExpiresIn=900,
        )
    else:
        upload_url = f"https://fake-storage.example.com/upload/{storage_key}?signed=FAKE&expires=900"

    return Response({"upload_url": upload_url, "storage_key": storage_key})


# ---------------------------------------------------------------------------
# POST /v1/edge/events
# ---------------------------------------------------------------------------

@api_view(["POST"])
@authentication_classes([DeviceKeyAuthentication])
@permission_classes([IsDeviceKey])
def edge_events(request):
    dk: DeviceKey = request.user
    ser = EdgeEventSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    d = ser.validated_data

    try:
        camera = Camera.objects.get(branch=dk.branch, camera_key=d["camera_id"])
    except Camera.DoesNotExist:
        return Response(
            {"error": f"camera_id '{d['camera_id']}' not found for this branch."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    prefix = f"uploads/{dk.branch.pk}/"
    if any(not d.get(key, "").startswith(prefix) for key in ("clip_key", "thumb_key")):
        return Response({"error": "Invalid storage key."}, status=status.HTTP_400_BAD_REQUEST)

    event, created = Event.objects.get_or_create(
        event_id=d["event_id"],
        defaults={
            "branch": dk.branch,
            "camera": camera,
            "type": d["type"],
            "confidence": d["confidence"],
            "occurred_at": d["occurred_at"],
            "meta": d.get("meta", {}),
            "status": "new",
        },
    )

    if event.branch_id != dk.branch_id:
        return Response(status=status.HTTP_409_CONFLICT)

    Clip.objects.get_or_create(
        event=event,
        defaults={
            "clip_key": d["clip_key"],
            "thumb_key": d.get("thumb_key", ""),
            "duration_s": d["duration_s"],
        },
    )

    if created:
        try:
            from .push import send_push_to_branch
            send_push_to_branch(dk.branch, event)
        except Exception:
            pass  # push failure must never block the AI service

    return Response(
        {"event_id": str(event.event_id)},
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )


# ---------------------------------------------------------------------------
# GET /v1/edge/feedback
# ---------------------------------------------------------------------------

@api_view(["GET"])
@authentication_classes([DeviceKeyAuthentication])
@permission_classes([IsDeviceKey])
def edge_feedback(request):
    dk: DeviceKey = request.user
    since_str = request.query_params.get("since", "")

    qs = Feedback.objects.filter(
        event__branch=dk.branch, is_false_alarm=True
    ).select_related("event")

    if since_str:
        try:
            since_dt = datetime.fromisoformat(since_str.replace("Z", "+00:00"))
            qs = qs.filter(created_at__gte=since_dt)
        except ValueError:
            return Response({"error": "Invalid 'since' datetime."}, status=400)

    results = [
        {"event_id": str(fb.event.event_id), "is_false_alarm": fb.is_false_alarm, "at": fb.created_at}
        for fb in qs.order_by("created_at")
    ]
    return Response({"results": results})
