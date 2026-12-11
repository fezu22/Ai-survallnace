import hashlib
import os

from django.contrib.auth import authenticate
from rest_framework import serializers
from rest_framework_simplejwt.tokens import RefreshToken

from .models import (
    Camera, Clip, DeviceKey, Event, Feedback,
    PushToken, Zone, Branch,
)


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------

class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, data):
        user = authenticate(email=data["email"], password=data["password"])
        if not user or not user.is_active:
            raise serializers.ValidationError("Invalid credentials.")
        data["user"] = user
        return data


# ---------------------------------------------------------------------------
# App API: event
# ---------------------------------------------------------------------------

class EventSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="event_id")
    camera_name = serializers.SerializerMethodField()
    branch_name = serializers.SerializerMethodField()
    occurred_at = serializers.DateTimeField()
    clip_url = serializers.SerializerMethodField()
    thumb_url = serializers.SerializerMethodField()
    duration_s = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = [
            "id", "type", "camera_name", "branch_name",
            "occurred_at", "confidence", "status",
            "duration_s", "clip_url", "thumb_url",
        ]

    def _signed_url(self, key, default_suffix=""):
        if not key:
            return None
        r2 = os.environ.get("R2_ENDPOINT", "")
        if r2:
            import boto3
            s3 = boto3.client(
                "s3",
                endpoint_url=r2,
                aws_access_key_id=os.environ.get("R2_ACCESS_KEY"),
                aws_secret_access_key=os.environ.get("R2_SECRET_KEY"),
            )
            return s3.generate_presigned_url(
                "get_object",
                Params={"Bucket": os.environ.get("R2_BUCKET", "surveillance"), "Key": key},
                ExpiresIn=900,
            )
        return f"https://fake-storage.example.com/{key}?signed=1&expires=900"

    def get_camera_name(self, obj):
        return obj.camera.name if obj.camera_id else ""

    def get_branch_name(self, obj):
        return obj.branch.name if obj.branch_id else ""

    def get_clip_url(self, obj):
        try:
            return self._signed_url(obj.clip.clip_key)
        except Exception:
            return None

    def get_thumb_url(self, obj):
        try:
            return self._signed_url(obj.clip.thumb_key)
        except Exception:
            return None

    def get_duration_s(self, obj):
        try:
            return obj.clip.duration_s
        except Exception:
            return None


# ---------------------------------------------------------------------------
# App API: devices
# ---------------------------------------------------------------------------

class PushTokenSerializer(serializers.ModelSerializer):
    class Meta:
        model = PushToken
        fields = ["token", "platform"]

    def create(self, validated_data):
        user = self.context["request"].user
        obj, _ = PushToken.objects.update_or_create(
            token=validated_data["token"],
            defaults={"user": user, "platform": validated_data["platform"]},
        )
        return obj


# ---------------------------------------------------------------------------
# AI edge API: event ingest
# ---------------------------------------------------------------------------

class EdgeEventSerializer(serializers.Serializer):
    event_id = serializers.UUIDField()
    camera_id = serializers.CharField(max_length=64)
    type = serializers.ChoiceField(choices=[c[0] for c in Event._meta.get_field("type").choices])
    confidence = serializers.FloatField(min_value=0.0, max_value=1.0)
    occurred_at = serializers.DateTimeField()
    clip_key = serializers.CharField(max_length=300)
    thumb_key = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    duration_s = serializers.IntegerField(min_value=1, max_value=60)
    meta = serializers.JSONField(required=False, default=dict)


class EdgeHeartbeatSerializer(serializers.Serializer):
    class CameraStatusSerializer(serializers.Serializer):
        camera_id = serializers.CharField()
        status = serializers.ChoiceField(choices=["online", "offline"])

    software_version = serializers.CharField(required=False, default="")
    queue_size = serializers.IntegerField(required=False, default=0)
    cameras = CameraStatusSerializer(many=True, required=False, default=list)


class EdgeUploadSerializer(serializers.Serializer):
    camera_id = serializers.CharField(max_length=64)
    kind = serializers.ChoiceField(choices=["clip", "thumb"])
    content_type = serializers.CharField(max_length=100)
