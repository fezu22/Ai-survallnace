"""Shared test fixtures."""
import hashlib
import uuid

import pytest

from core.models import (
    Branch, Camera, Client, DeviceKey, Event,
    User, UserBranch, Zone,
)


def make_client(name="Acme"):
    return Client.objects.create(name=name)


def make_branch(client, name="Main"):
    return Branch.objects.create(client=client, name=name)


def make_user(client, role, email=None, branch=None):
    email = email or f"{role}_{uuid.uuid4().hex[:6]}@test.com"
    u = User.objects.create_user(email=email, password="pass", name=role.title(), role=role, client=client)
    if branch:
        UserBranch.objects.create(user=u, branch=branch)
    return u


def make_camera(branch, key="cam_1"):
    return Camera.objects.create(
        branch=branch, camera_key=key, name=key, rtsp_url_encrypted="enc"
    )


def make_event(branch, camera, event_id=None):
    return Event.objects.create(
        event_id=event_id or uuid.uuid4(),
        branch=branch, camera=camera,
        type="after_hours_motion", confidence=0.9,
        occurred_at="2026-12-10T00:00:00Z",
    )


def make_device_key(branch, raw_key=None):
    raw_key = raw_key or uuid.uuid4().hex
    dk = DeviceKey.objects.create(
        branch=branch,
        name="test key",
        key_hash=hashlib.sha256(raw_key.encode()).hexdigest(),
    )
    return dk, raw_key
