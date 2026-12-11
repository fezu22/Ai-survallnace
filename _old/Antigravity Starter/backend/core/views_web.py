"""
Web UI views — session-based auth, Django templates + HTMX.

URLs:
  GET  /web/login
  POST /web/login
  POST /web/logout
  GET  /web/events
  GET  /web/events/<event_id>
  POST /web/events/<event_id>/false-alarm   (HTMX)
  DELETE /web/events/<event_id>/false-alarm (HTMX via method override)
"""
import os
import zoneinfo

from django.contrib.auth import authenticate, login as auth_login, logout as auth_logout
from django.contrib.auth.decorators import login_required
from django.core.paginator import Paginator
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_http_methods

from .models import AuditLog, Clip, Feedback
from .scoping import events_for


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _signed_url(key):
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


def _localize(dt, tz_name):
    """Convert UTC datetime to branch local timezone."""
    try:
        tz = zoneinfo.ZoneInfo(tz_name)
        return dt.astimezone(tz)
    except Exception:
        return dt


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------

def login_view(request):
    if request.user.is_authenticated:
        return redirect("web_event_list")

    error = None
    if request.method == "POST":
        email = request.POST.get("email", "").strip()
        password = request.POST.get("password", "")
        user = authenticate(request, email=email, password=password)
        if user and user.is_active:
            auth_login(request, user)
            AuditLog.objects.create(user=user, action="login")
            return redirect(request.POST.get("next", "web_event_list"))
        else:
            AuditLog.objects.create(action="login_failed", details={"email": email})
            error = "Invalid email or password."

    return render(request, "core/login.html", {"error": error, "next": request.GET.get("next", "")})


@require_http_methods(["POST"])
def logout_view(request):
    auth_logout(request)
    return redirect("web_login")


# ---------------------------------------------------------------------------
# Events
# ---------------------------------------------------------------------------

@login_required(login_url="/web/login")
def event_list_view(request):
    qs = (
        events_for(request.user)
        .select_related("camera", "branch", "clip")
        .order_by("-occurred_at")
    )
    paginator = Paginator(qs, 20)
    page_number = request.GET.get("page", 1)
    page_obj = paginator.get_page(page_number)

    # Localize timestamps to each event's branch timezone
    events_ctx = []
    for event in page_obj:
        tz_name = event.branch.timezone if event.branch_id else "UTC"
        events_ctx.append({
            "event": event,
            "occurred_local": _localize(event.occurred_at, tz_name),
        })

    return render(request, "core/event_list.html", {
        "page_obj": page_obj,
        "events_ctx": events_ctx,
        "user": request.user,
    })


@login_required(login_url="/web/login")
def event_detail_view(request, event_id):
    qs = events_for(request.user).select_related("camera", "branch")
    event = get_object_or_404(qs, event_id=event_id)

    tz_name = event.branch.timezone if event.branch_id else "UTC"
    occurred_local = _localize(event.occurred_at, tz_name)

    try:
        clip = event.clip
        clip_url = _signed_url(clip.clip_key)
        thumb_url = _signed_url(clip.thumb_key) if clip.thumb_key else None
        duration_s = clip.duration_s
    except Exception:
        clip_url = None
        thumb_url = None
        duration_s = None

    return render(request, "core/event_detail.html", {
        "event": event,
        "occurred_local": occurred_local,
        "clip_url": clip_url,
        "thumb_url": thumb_url,
        "duration_s": duration_s,
        "user": request.user,
    })


@login_required(login_url="/web/login")
@require_http_methods(["POST", "DELETE"])
def false_alarm_view(request, event_id):
    qs = events_for(request.user)
    event = get_object_or_404(qs, event_id=event_id)

    # HTMX sends DELETE via POST with _method=DELETE or X-HTTP-Method-Override header
    method = (
        request.headers.get("X-HTTP-Method-Override", "")
        or request.POST.get("_method", "")
    ).upper() or request.method.upper()

    if method == "DELETE":
        event.status = "new"
        event.save(update_fields=["status"])
        Feedback.objects.filter(event=event, user=request.user).delete()
    else:
        event.status = "false_alarm"
        event.save(update_fields=["status"])
        Feedback.objects.update_or_create(
            event=event, user=request.user,
            defaults={"is_false_alarm": True},
        )

    # Return just the status fragment for HTMX; full redirect otherwise
    if request.headers.get("HX-Request"):
        return render(request, "core/_false_alarm_btn.html", {"event": event})
    return redirect("web_event_detail", event_id=event_id)
