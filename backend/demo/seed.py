"""
Demo data seed — creates one client, one branch, 4 cameras, an owner, a manager, and 40 events.

Usage (from backend/):
  .venv\\Scripts\\python.exe demo\\seed.py

Requires Django to be set up (python manage.py migrate already done).
"""
import os, sys, random, uuid, hashlib, datetime
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django
django.setup()

from django.utils import timezone
from core.models import (
    Branch, Camera, Client, Clip, DeviceKey,
    Event, User, UserBranch,
)

EVENT_TYPES = ["after_hours_motion", "crowding", "running", "camera_offline"]


def run():
    SEED_NS = uuid.UUID('a1b2c3d4-e5f6-7890-abcd-ef1234567890')
    from django.conf import settings
    if not settings.DEBUG:
        raise RuntimeError("Demo seed requires DEBUG=True.")
    print("Seeding demo data …")

    # Client
    client, _ = Client.objects.get_or_create(name="Demo Shop")

    # Branch
    branch, _ = Branch.objects.get_or_create(
        client=client, name="Main Branch",
        defaults={"address": "123 Demo Street", "timezone": "Asia/Karachi"},
    )

    # Cameras
    cam_names = [
        ("cam_front", "Front Door"),
        ("cam_back", "Back Entrance"),
        ("cam_cash", "Cash Counter"),
        ("cam_store", "Storage Room"),
    ]
    cameras = []
    for key, name in cam_names:
        cam, _ = Camera.objects.get_or_create(
            branch=branch, camera_key=key,
            defaults={"name": name, "rtsp_url_encrypted": "ENCRYPTED_PLACEHOLDER"},
        )
        cameras.append(cam)

    # Owner
    owner_email = "owner@demo.com"
    if not User.objects.filter(email=owner_email).exists():
        owner = User.objects.create_user(
            email=owner_email, password="Demo1234!",
            name="Demo Owner", role="owner", client=client,
        )
    else:
        owner = User.objects.get(email=owner_email)

    # Manager
    mgr_email = "manager@demo.com"
    if not User.objects.filter(email=mgr_email).exists():
        manager = User.objects.create_user(
            email=mgr_email, password="Demo1234!",
            name="Demo Manager", role="manager", client=client,
        )
        UserBranch.objects.get_or_create(user=manager, branch=branch)
    else:
        manager = User.objects.get(email=mgr_email)

    # Device key for the AI service
    raw_key = "demo-device-key-abc123"
    key_hash = hashlib.sha256(raw_key.encode()).hexdigest()
    DeviceKey.objects.get_or_create(
        key_hash=key_hash,
        defaults={"branch": branch, "name": "Demo AI Service"},
    )

    # Events (40)
    now = timezone.now()
    created = 0
    for i in range(40):
        cam = random.choice(cameras)
        etype = random.choice(EVENT_TYPES)
        occurred = now - datetime.timedelta(hours=random.randint(1, 72))
        eid = uuid.uuid5(SEED_NS, f'event-{i}')

        if not Event.objects.filter(event_id=eid).exists():
            event = Event.objects.create(
                event_id=eid,
                branch=branch, camera=cam,
                type=etype,
                confidence=round(random.uniform(0.6, 1.0), 2),
                occurred_at=occurred,
                meta={"zone": "entrance", "people": random.randint(1, 5)},
                status=random.choice(["new", "new", "new", "false_alarm"]),
            )
            Clip.objects.create(
                event=event,
                clip_key=f"uploads/{branch.pk}/demo/{eid}.mp4",
                thumb_key=f"uploads/{branch.pk}/demo/{eid}.jpg",
                duration_s=random.randint(5, 30),
            )
            created += 1

    print(f"Done. {created} events created.")
    print()
    print("Login credentials:")
    print(f"  Owner   : {owner_email} / Demo1234!")
    print(f"  Manager : {mgr_email} / Demo1234!")
    print(f"  Device key: {raw_key}  (for AI service)")


if __name__ == "__main__":
    run()
