import datetime
import pytest
from django.utils import timezone
from rest_framework.test import APIClient
from tests.fixtures import make_branch, make_camera, make_client, make_event, make_user

pytestmark = pytest.mark.django_db(transaction=True)


def test_login_and_me():
    client = make_client()
    branch = make_branch(client)
    user = make_user(client, "manager", branch=branch)
    api = APIClient()
    assert api.post("/api/auth/login", {"email": user.email, "password": "wrong"}, format="json").status_code == 400
    response = api.post("/api/auth/login", {"email": user.email, "password": "pass"}, format="json")
    assert response.status_code == 200
    assert "access" in response.data and "refresh" in response.data
    api.credentials(HTTP_AUTHORIZATION="Bearer " + response.data["access"])
    me = api.get("/api/me")
    assert me.status_code == 200 and me.data["email"] == user.email
    assert str(branch.pk) in [b["id"] for b in me.data["branches"]]


def test_events_pagination_order_and_scope():
    client = make_client()
    a, b = make_branch(client, "A"), make_branch(client, "B")
    cam_a, cam_b = make_camera(a), make_camera(b)
    user = make_user(client, "manager", branch=a)
    other = make_event(b, cam_b)
    for i in range(21):
        event = make_event(a, cam_a)
        event.occurred_at = timezone.now() - datetime.timedelta(minutes=i)
        event.save(update_fields=["occurred_at"])
    api = APIClient()
    api.force_authenticate(user=user)
    first = api.get("/api/events?page=1")
    assert first.status_code == 200 and first.data["count"] == 21 and len(first.data["results"]) == 20
    times = [e["occurred_at"] for e in first.data["results"]]
    assert times == sorted(times, reverse=True)
    assert len(api.get("/api/events?page=2").data["results"]) == 1
    assert api.get("/api/events?page=3").data["results"] == []
    assert api.get(f"/api/events/{other.event_id}").status_code == 404
    other_user = make_user(client, "manager", branch=make_branch(client, "C"))
    api.force_authenticate(user=other_user)
    assert api.get("/api/events").data["results"] == []


def test_false_alarm_and_devices():
    client = make_client()
    branch = make_branch(client)
    cam = make_camera(branch)
    event = make_event(branch, cam)
    user = make_user(client, "manager", branch=branch)
    api = APIClient()
    api.force_authenticate(user=user)
    url = f"/api/events/{event.event_id}/false-alarm"
    assert api.post(url).data["status"] == "false_alarm"
    assert api.delete(url).data["status"] == "new"
    assert api.post("/api/devices", {"token": "test-token", "platform": "android"}, format="json").status_code == 201
