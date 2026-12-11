"""
AI Surveillance System: models for MongoDB (django-mongodb-backend).
Same 13 collections and field names as schema.sql and the Database Structure document.
Only the Django backend touches the database. The AI service uses the AI API.

MongoDB has no CHECK constraints and no foreign key enforcement in the database, so:
  * choices are checked by Django (full_clean / DRF serializers) and by the tests,
  * the rules in clean() methods are checked the same way,
  * unique rules use unique indexes (these ARE enforced by MongoDB).
"""
import datetime
import uuid

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

EVENT_TYPES = [
    # MVP
    ("after_hours_motion", "After-hours motion"),
    ("crowding", "Crowding"),
    ("running", "Running"),
    ("camera_offline", "Camera offline"),
    # later versions (allowed now so the contract does not change)
    ("unusual_movement", "Unusual movement"),
    ("fight", "Fight"),
    ("fall", "Fall"),
    ("robbery", "Robbery"),
    ("suspicious_behaviour", "Suspicious behaviour"),
    ("forced_entry", "Forced entry"),
    ("customer_wait_over", "Customer wait over limit"),
    ("queue_over_limit", "Queue over limit"),
    ("cash_drawer_no_sale", "Cash drawer, no sale"),
    ("fire", "Fire"),
    ("smoke", "Smoke"),
    ("camera_tamper", "Camera tamper"),
]


# ---------------------------------------------------------------------------
# 1. Clients, branches, users
# ---------------------------------------------------------------------------
class Client(models.Model):
    name = models.CharField(max_length=200)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "clients"

    def __str__(self):
        return self.name


class Branch(models.Model):
    client = models.ForeignKey(Client, on_delete=models.PROTECT, related_name="branches")
    name = models.CharField(max_length=200)
    address = models.TextField(blank=True)
    timezone = models.CharField(max_length=64, default="Asia/Karachi")
    # Rules the AI service reads through GET /v1/edge/config. Only the super admin edits them.
    after_hours_start = models.TimeField(default=datetime.time(21, 0))   # shop closes
    after_hours_end = models.TimeField(default=datetime.time(8, 0))      # shop opens
    crowd_limit = models.PositiveIntegerField(default=5, validators=[MinValueValidator(1)])
    running_enabled = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "branches"
        constraints = [models.UniqueConstraint(fields=["client", "name"], name="uniq_branch_name_per_client")]

    def __str__(self):
        return self.name


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, password=None, **extra):
        if not email:
            raise ValueError("Email is required")
        user = self.model(email=self.normalize_email(email), **extra)
        user.set_password(password)
        user.full_clean(exclude=["password"])
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra):
        extra.setdefault("role", "super_admin")
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        extra.setdefault("name", "Super admin")
        return self.create_user(email, password, **extra)


class User(AbstractBaseUser, PermissionsMixin):
    ROLES = [("super_admin", "Super admin"), ("owner", "Owner"), ("manager", "Manager")]

    client = models.ForeignKey(Client, null=True, blank=True, on_delete=models.PROTECT, related_name="users")
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=200)
    role = models.CharField(max_length=20, choices=ROLES)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)        # may open the Django admin
    created_at = models.DateTimeField(auto_now_add=True)
    # password and last_login come from AbstractBaseUser (the password is hashed)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["name"]
    objects = UserManager()

    class Meta:
        db_table = "users"

    def clean(self):
        # super_admin has no client; owner and manager must have one
        if (self.role == "super_admin") != (self.client_id is None):
            raise ValidationError("Only a super admin has no client; owners and managers need one.")

    def __str__(self):
        return self.email


class UserBranch(models.Model):
    """Which branches a user may see. The backend filters EVERY query through this."""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="user_branches")
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name="user_branches")

    class Meta:
        db_table = "user_branches"
        constraints = [models.UniqueConstraint(fields=["user", "branch"], name="uniq_user_branch")]


# ---------------------------------------------------------------------------
# 2. Cameras and zones (the AI service reads these through GET /v1/edge/config)
# ---------------------------------------------------------------------------
class Camera(models.Model):
    STATUS = [("online", "Online"), ("offline", "Offline"), ("unknown", "Unknown")]

    branch = models.ForeignKey(Branch, on_delete=models.PROTECT, related_name="cameras")
    camera_key = models.CharField(max_length=64)          # API: camera_id, e.g. cam_front_door
    name = models.CharField(max_length=200)               # shown to people
    rtsp_url_encrypted = models.TextField()               # ENCRYPTED sub-stream address; never logged
    enabled = models.BooleanField(default=True)
    status = models.CharField(max_length=10, choices=STATUS, default="unknown")
    last_seen = models.DateTimeField(null=True, blank=True)   # set by POST /v1/edge/heartbeat
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "cameras"
        constraints = [models.UniqueConstraint(fields=["branch", "camera_key"], name="uniq_camera_key_per_branch")]

    def __str__(self):
        return f"{self.name} ({self.camera_key})"


class Zone(models.Model):
    TYPES = [("after_hours", "After hours"), ("crowd", "Crowd"), ("restricted", "Restricted")]

    camera = models.ForeignKey(Camera, on_delete=models.CASCADE, related_name="zones")
    name = models.CharField(max_length=100)
    type = models.CharField(max_length=20, choices=TYPES)
    polygon = models.JSONField()    # list of [x, y] points, each 0 to 1 of the frame width and height

    class Meta:
        db_table = "zones"
        constraints = [models.UniqueConstraint(fields=["camera", "name"], name="uniq_zone_name_per_camera")]


class CameraStatusHistory(models.Model):
    camera = models.ForeignKey(Camera, on_delete=models.CASCADE, related_name="status_history")
    status = models.CharField(max_length=10, choices=[("online", "Online"), ("offline", "Offline")])
    at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "camera_status_history"
        indexes = [models.Index(fields=["camera", "-at"], name="idx_camstatus_camera_at")]


# ---------------------------------------------------------------------------
# 3. The AI service's access key (one per shop or per AI service)
# ---------------------------------------------------------------------------
class DeviceKey(models.Model):
    branch = models.ForeignKey(Branch, on_delete=models.PROTECT, related_name="device_keys")
    name = models.CharField(max_length=200)
    key_hash = models.CharField(max_length=128, unique=True)   # hash only; the key is shown once
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "device_keys"


# ---------------------------------------------------------------------------
# 4. Events, clips, feedback
# ---------------------------------------------------------------------------
class Event(models.Model):
    STATUS = [("new", "New"), ("false_alarm", "False alarm")]

    # API: event_id. Made by the AI service. The UNIQUE index makes a repeated event_id harmless.
    event_id = models.UUIDField(unique=True, default=uuid.uuid4, editable=False)
    branch = models.ForeignKey(Branch, on_delete=models.PROTECT, related_name="events")
    camera = models.ForeignKey(Camera, on_delete=models.PROTECT, related_name="events")
    type = models.CharField(max_length=40, choices=EVENT_TYPES)
    confidence = models.FloatField(validators=[MinValueValidator(0.0), MaxValueValidator(1.0)])
    occurred_at = models.DateTimeField()                       # UTC
    meta = models.JSONField(default=dict, blank=True)          # behaviour only, never identity
    status = models.CharField(max_length=12, choices=STATUS, default="new")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "events"
        indexes = [
            models.Index(fields=["branch", "-occurred_at"], name="idx_events_branch_time"),
            models.Index(fields=["branch", "type", "-occurred_at"], name="idx_events_branch_type_time"),
            models.Index(fields=["camera", "-occurred_at"], name="idx_events_camera_time"),
        ]


class Clip(models.Model):
    """One clip per event. The file is in storage; only keys are kept here."""
    event = models.OneToOneField(Event, on_delete=models.CASCADE, related_name="clip")
    clip_key = models.CharField(max_length=300)               # API: clip_key
    thumb_key = models.CharField(max_length=300, blank=True)  # API: thumb_key
    duration_s = models.PositiveIntegerField(validators=[MinValueValidator(1), MaxValueValidator(60)])
    created_at = models.DateTimeField(auto_now_add=True)
    deleted_at = models.DateTimeField(null=True, blank=True)  # set by the 30 day clean-up job

    class Meta:
        db_table = "clips"
        indexes = [models.Index(fields=["created_at"], name="idx_clips_created")]


class Feedback(models.Model):
    """A user's false alarm label. The AI service reads it with GET /v1/edge/feedback?since="""
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="feedback")
    user = models.ForeignKey(User, on_delete=models.PROTECT, related_name="feedback")
    is_false_alarm = models.BooleanField()
    reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "feedback"
        constraints = [models.UniqueConstraint(fields=["event", "user"], name="uniq_feedback_per_user")]
        indexes = [models.Index(fields=["created_at"], name="idx_feedback_created")]


# ---------------------------------------------------------------------------
# 5. Push tokens and audit log
# ---------------------------------------------------------------------------
class PushToken(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="push_tokens")
    token = models.CharField(max_length=400, unique=True)
    platform = models.CharField(max_length=10, choices=[("android", "Android"), ("ios", "iOS")])
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "push_tokens"


class AuditLog(models.Model):
    user = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=60)      # login, login_failed, rule_changed, camera_added ...
    object_type = models.CharField(max_length=60, blank=True)
    object_id = models.CharField(max_length=60, blank=True)
    details = models.JSONField(default=dict, blank=True)
    at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "audit_log"
        indexes = [models.Index(fields=["-at"], name="idx_audit_at")]
