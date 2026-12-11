import hashlib
import secrets

from django.core.management.base import BaseCommand, CommandError

from core.encryption import encrypt_rtsp
from core.models import Branch, Camera, Client, DeviceKey


class Command(BaseCommand):
    help = "Set up a client, branch, camera, and device key."

    def add_arguments(self, parser):
        for option in (
            "client-name",
            "branch-name",
            "branch-address",
            "branch-tz",
            "camera-key",
            "camera-name",
            "rtsp-url",
        ):
            parser.add_argument(f"--{option}", required=True)

    def handle(self, *args, **options):
        encrypted_url = encrypt_rtsp(options["rtsp_url"])
        if encrypted_url == options["rtsp_url"]:
            raise CommandError("RTSP encryption is unavailable; configure a valid CAMERA_KEY_SECRET.")

        client, _ = Client.objects.get_or_create(name=options["client_name"])
        branch, _ = Branch.objects.get_or_create(
            client=client,
            name=options["branch_name"],
            defaults={"address": options["branch_address"], "timezone": options["branch_tz"]},
        )
        Camera.objects.get_or_create(
            branch=branch,
            camera_key=options["camera_key"],
            defaults={"name": options["camera_name"], "rtsp_url_encrypted": encrypted_url},
        )
        raw_key = secrets.token_urlsafe(32)
        DeviceKey.objects.create(
            branch=branch,
            name=options["camera_name"],
            key_hash=hashlib.sha256(raw_key.encode()).hexdigest(),
        )
        self.stdout.write("SAVE THIS KEY — it will not be shown again.")
        self.stdout.write(raw_key)
