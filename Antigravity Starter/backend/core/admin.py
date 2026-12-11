from django.contrib import admin

from .models import (
    AuditLog, Branch, Camera, CameraStatusHistory, Clip,
    Client, DeviceKey, Event, Feedback, PushToken, User,
    UserBranch, Zone,
)


class ReadOnlyAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Client)
class ClientAdmin(admin.ModelAdmin):
    list_display = ("name", "is_active", "created_at")
    list_filter = ("is_active",)


@admin.register(Branch)
class BranchAdmin(admin.ModelAdmin):
    list_display = ("name", "client", "is_active", "timezone")
    list_filter = ("is_active", "client")


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("email", "name", "role", "client", "is_active", "is_staff")
    list_filter = ("role", "is_active")
    search_fields = ("email", "name")
    exclude = ("password",)


@admin.register(UserBranch)
class UserBranchAdmin(admin.ModelAdmin):
    list_display = ("user", "branch")


@admin.register(Camera)
class CameraAdmin(admin.ModelAdmin):
    list_display = ("name", "camera_key", "branch", "status", "enabled", "last_seen")
    list_filter = ("status", "enabled")
    exclude = ("rtsp_url_encrypted",)  # never show in list


@admin.register(Zone)
class ZoneAdmin(admin.ModelAdmin):
    list_display = ("name", "camera", "type")


@admin.register(CameraStatusHistory)
class CameraStatusHistoryAdmin(ReadOnlyAdmin):
    list_display = ("camera", "status", "at")


@admin.register(DeviceKey)
class DeviceKeyAdmin(admin.ModelAdmin):
    list_display = ("name", "branch", "is_active", "created_at", "last_used_at")
    list_filter = ("is_active",)
    readonly_fields = ("key_hash",)


@admin.register(Event)
class EventAdmin(ReadOnlyAdmin):
    list_display = ("event_id", "type", "camera", "branch", "status", "confidence", "occurred_at")
    list_filter = ("type", "status")


@admin.register(Clip)
class ClipAdmin(ReadOnlyAdmin):
    list_display = ("event", "clip_key", "duration_s", "created_at")


@admin.register(Feedback)
class FeedbackAdmin(ReadOnlyAdmin):
    list_display = ("event", "user", "is_false_alarm", "created_at")


@admin.register(PushToken)
class PushTokenAdmin(admin.ModelAdmin):
    list_display = ("user", "platform", "created_at")


@admin.register(AuditLog)
class AuditLogAdmin(ReadOnlyAdmin):
    list_display = ("action", "user", "object_type", "object_id", "at")
    list_filter = ("action",)
