"""
Edge API tests (PROMPT.md Phase 3).

Same event_id twice → one event, one clip.
Wrong key → 401.
Key for branch A cannot post for a camera of branch B.
"""
import hashlib
import uuid

import pytest
from django.test import TestCase
from rest_framework.test import APIClient

from core.models import Clip, Event
from tests.fixtures import (
    make_branch, make_camera, make_client, make_device_key, make_event,
)

pytestmark = pytest.mark.django_db(transaction=True)


def edge_client(raw_key):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {raw_key}")
    return client


def valid_event_payload(camera_key, event_id=None, branch=None):
    return {
        "event_id": str(event_id or uuid.uuid4()),
        "camera_id": camera_key,
        "type": "after_hours_motion",
        "confidence": 0.85,
        "occurred_at": "2026-12-10T01:00:00Z",
        "clip_key": f"uploads/{branch.pk if branch else 'branch'}/2026-12-10/test.mp4",
        "thumb_key": f"uploads/{branch.pk if branch else 'branch'}/2026-12-10/test.jpg",
        "duration_s": 15,
        "meta": {},
    }


# ---------------------------------------------------------------------------
# Idempotency: same event_id twice → one event, one clip
# ---------------------------------------------------------------------------

def test_same_event_id_twice_creates_one_event():
    client = make_client()
    branch = make_branch(client)
    cam = make_camera(branch, "cam_1")
    dk, raw_key = make_device_key(branch)

    eid = uuid.uuid4()
    payload = valid_event_payload("cam_1", event_id=eid, branch=branch)

    c = edge_client(raw_key)
    r1 = c.post("/v1/edge/events", payload, format="json")
    r2 = c.post("/v1/edge/events", payload, format="json")

    assert r1.status_code == 201
    assert r2.status_code == 200
    assert Event.objects.filter(event_id=eid).count() == 1
    assert Clip.objects.filter(event__event_id=eid).count() == 1


# ---------------------------------------------------------------------------
# Auth: wrong key → 401
# ---------------------------------------------------------------------------

def test_wrong_key_returns_401():
    c = edge_client("wrong-key-totally")
    r = c.post("/v1/edge/events", valid_event_payload("cam_1"), format="json")
    assert r.status_code == 401


# ---------------------------------------------------------------------------
# Branch isolation: key for branch A cannot post camera from branch B
# ---------------------------------------------------------------------------

def test_key_cannot_post_camera_of_another_branch():
    client = make_client()
    branch_a = make_branch(client, "A")
    branch_b = make_branch(client, "B")

    cam_b = make_camera(branch_b, "cam_b")
    dk_a, raw_key_a = make_device_key(branch_a)

    payload = valid_event_payload("cam_b")  # camera belongs to branch B
    c = edge_client(raw_key_a)
    r = c.post("/v1/edge/events", payload, format="json")
    assert r.status_code == 400  # camera not found for this branch


def test_other_branch_storage_key_rejected():
    client = make_client()
    a, b = make_branch(client, "A"), make_branch(client, "B")
    make_camera(a)
    _, key = make_device_key(a)
    response = edge_client(key).post("/v1/edge/events", valid_event_payload("cam_1", branch=b), format="json")
    assert response.status_code == 400


def test_duplicate_event_from_other_branch_returns_conflict():
    client = make_client()
    a, b = make_branch(client, "A"), make_branch(client, "B")
    cam_a = make_camera(a)
    make_camera(b)
    event = make_event(a, cam_a)
    _, key = make_device_key(b)
    response = edge_client(key).post("/v1/edge/events", valid_event_payload("cam_1", event.event_id, b), format="json")
    assert response.status_code == 409
    assert not Clip.objects.filter(event=event).exists()


def test_config_includes_rtsp_url():
    client = make_client()
    branch = make_branch(client)
    make_camera(branch)
    _, key = make_device_key(branch)
    response = edge_client(key).get("/v1/edge/config")
    assert response.status_code == 200
    assert response.data["cameras"][0]["rtsp_url"] == "enc"
