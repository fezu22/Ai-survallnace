"""
Scoping tests (PROMPT.md Phase 2).

A manager cannot read another branch's events (list and by id, 404).
An owner sees only their client's branches.
Client X cannot see Client Y data.
Wrong event type or confidence outside 0-1 fails full_clean().
User without client and not super_admin fails full_clean().
Unique rules: camera_key per branch, zone name per camera.
"""
import uuid

import pytest
from django.core.exceptions import ValidationError
from django.test import RequestFactory

from core.models import Branch, Camera, Client, Event, User, UserBranch, Zone
from core.scoping import branch_ids_for, events_for
from tests.fixtures import (
    make_branch, make_camera, make_client, make_device_key,
    make_event, make_user,
)


pytestmark = pytest.mark.django_db(transaction=True)


# ---------------------------------------------------------------------------
# Scoping: manager sees only their branch
# ---------------------------------------------------------------------------

def test_manager_cannot_see_other_branch_events():
    client = make_client()
    branch_a = make_branch(client, "A")
    branch_b = make_branch(client, "B")
    manager = make_user(client, "manager", branch=branch_a)

    cam_b = make_camera(branch_b, "cam_b")
    event_b = make_event(branch_b, cam_b)

    qs = events_for(manager)
    assert not qs.filter(pk=event_b.pk).exists(), "Manager should not see branch B events"


def test_manager_cannot_get_other_branch_event_by_id():
    client = make_client()
    branch_a = make_branch(client, "A")
    branch_b = make_branch(client, "B")
    manager = make_user(client, "manager", branch=branch_a)

    cam_b = make_camera(branch_b, "cam_b")
    event_b = make_event(branch_b, cam_b)

    qs = events_for(manager)
    assert not qs.filter(event_id=event_b.event_id).exists()


# ---------------------------------------------------------------------------
# Scoping: owner sees only their client's branches
# ---------------------------------------------------------------------------

def test_owner_sees_only_own_client_branches():
    client_a = make_client("A")
    client_b = make_client("B")
    branch_a = make_branch(client_a)
    branch_b = make_branch(client_b)

    owner_a = make_user(client_a, "owner")

    ids = branch_ids_for(owner_a)
    assert branch_a.pk in ids
    assert branch_b.pk not in ids


def test_client_x_cannot_see_client_y_events():
    client_x = make_client("X")
    client_y = make_client("Y")
    branch_x = make_branch(client_x)
    branch_y = make_branch(client_y)
    owner_x = make_user(client_x, "owner")

    cam_y = make_camera(branch_y, "cam_y")
    event_y = make_event(branch_y, cam_y)

    qs = events_for(owner_x)
    assert not qs.filter(pk=event_y.pk).exists()


# ---------------------------------------------------------------------------
# Validation: event type and confidence
# ---------------------------------------------------------------------------

def test_wrong_event_type_fails():
    client = make_client()
    branch = make_branch(client)
    cam = make_camera(branch)
    event = Event(
        event_id=uuid.uuid4(), branch=branch, camera=cam,
        type="invalid_type", confidence=0.5,
        occurred_at="2026-12-10T00:00:00Z",
    )
    with pytest.raises(ValidationError):
        event.full_clean()


def test_confidence_above_1_fails():
    client = make_client()
    branch = make_branch(client)
    cam = make_camera(branch)
    event = Event(
        event_id=uuid.uuid4(), branch=branch, camera=cam,
        type="crowding", confidence=1.5,
        occurred_at="2026-12-10T00:00:00Z",
    )
    with pytest.raises(ValidationError):
        event.full_clean()


def test_confidence_below_0_fails():
    client = make_client()
    branch = make_branch(client)
    cam = make_camera(branch)
    event = Event(
        event_id=uuid.uuid4(), branch=branch, camera=cam,
        type="crowding", confidence=-0.1,
        occurred_at="2026-12-10T00:00:00Z",
    )
    with pytest.raises(ValidationError):
        event.full_clean()


# ---------------------------------------------------------------------------
# Validation: user must have client unless super_admin
# ---------------------------------------------------------------------------

def test_manager_without_client_fails():
    user = User(email="x@x.com", name="X", role="manager", client=None)
    with pytest.raises(ValidationError):
        user.full_clean()


def test_super_admin_without_client_ok():
    user = User(email="sa@x.com", name="SA", role="super_admin", client=None, is_staff=True)
    user.set_unusable_password()
    user.full_clean()  # should not raise


# ---------------------------------------------------------------------------
# Unique: camera_key per branch, zone name per camera
# ---------------------------------------------------------------------------

def test_duplicate_camera_key_fails():
    client = make_client()
    branch = make_branch(client)
    make_camera(branch, "cam_x")
    with pytest.raises(Exception):
        make_camera(branch, "cam_x")  # duplicate


def test_duplicate_zone_name_per_camera_fails():
    client = make_client()
    branch = make_branch(client)
    cam = make_camera(branch)
    Zone.objects.create(camera=cam, name="entrance", type="after_hours", polygon=[[0, 0]])
    with pytest.raises(Exception):
        Zone.objects.create(camera=cam, name="entrance", type="crowd", polygon=[[0, 0]])
