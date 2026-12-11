"""
Management command: delete clips older than 30 days.

Usage:
  python manage.py cleanup_clips [--dry-run]

Runs in Docker via cron or Celery beat (once a day).
"""
import os
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from core.models import Clip


class Command(BaseCommand):
    help = "Mark and delete clips older than 30 days."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Print what would be deleted without deleting.")

    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        cutoff = timezone.now() - timedelta(days=30)

        old_clips = Clip.objects.filter(created_at__lt=cutoff, deleted_at__isnull=True)
        count = old_clips.count()

        if count == 0:
            self.stdout.write("No clips to clean up.")
            return

        self.stdout.write(f"{'[DRY RUN] ' if dry_run else ''}Found {count} clips to delete.")

        r2_endpoint = os.environ.get("R2_ENDPOINT", "")
        s3 = None
        if r2_endpoint and not dry_run:
            import boto3
            s3 = boto3.client(
                "s3",
                endpoint_url=r2_endpoint,
                aws_access_key_id=os.environ.get("R2_ACCESS_KEY"),
                aws_secret_access_key=os.environ.get("R2_SECRET_KEY"),
            )
            bucket = os.environ.get("R2_BUCKET", "surveillance")

        deleted = 0
        for clip in old_clips.iterator():
            if dry_run:
                self.stdout.write(f"  would delete: {clip.clip_key}")
                continue

            if s3:
                for key in filter(None, [clip.clip_key, clip.thumb_key]):
                    try:
                        s3.delete_object(Bucket=bucket, Key=key)
                    except Exception as e:
                        self.stderr.write(f"  R2 delete failed for {key}: {e}")

            clip.deleted_at = timezone.now()
            clip.save(update_fields=["deleted_at"])
            deleted += 1

        if not dry_run:
            self.stdout.write(self.style.SUCCESS(f"Marked {deleted} clips as deleted."))
