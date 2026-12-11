"""
App API views — used by the React Native mobile app.

Endpoints:
  POST /api/auth/login
  POST /api/auth/refresh
  GET  /api/me
  GET  /api/events
  GET  /api/events/<event_id>
  POST /api/events/<event_id>/false-alarm
  DELETE /api/events/<event_id>/false-alarm
  POST /api/devices
"""
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from .models import AuditLog, Event, Feedback, UserBranch
from .scoping import branch_ids_for, events_for
from .serializers import EventSerializer, LoginSerializer, PushTokenSerializer


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------

@api_view(["POST"])
@permission_classes([AllowAny])
def login(request):
    ser = LoginSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    user = ser.validated_data["user"]
    refresh = RefreshToken.for_user(user)
    AuditLog.objects.create(user=user, action="login")
    return Response({"access": str(refresh.access_token), "refresh": str(refresh)})


@api_view(["POST"])
@permission_classes([AllowAny])
def token_refresh(request):
    from rest_framework_simplejwt.serializers import TokenRefreshSerializer
    ser = TokenRefreshSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    return Response(ser.validated_data)


# ---------------------------------------------------------------------------
# Me
# ---------------------------------------------------------------------------

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me(request):
    user = request.user
    branches = []
    if user.role == "super_admin":
        from .models import Branch
        branches = list(Branch.objects.filter(is_active=True).values("id", "name"))
    elif user.role == "owner":
        from .models import Branch
        branches = list(Branch.objects.filter(client=user.client, is_active=True).values("id", "name"))
    else:
        branches = list(
            UserBranch.objects.filter(user=user).select_related("branch")
            .values("branch__id", "branch__name")
        )
        branches = [{"id": b["branch__id"], "name": b["branch__name"]} for b in branches]

    return Response({
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "branches": [{"id": str(b["id"]), "name": b["name"]} for b in branches],
    })


# ---------------------------------------------------------------------------
# Events
# ---------------------------------------------------------------------------

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def event_list(request):
    from rest_framework.pagination import PageNumberPagination
    from rest_framework.exceptions import NotFound

    class EmptyPagePagination(PageNumberPagination):
        def paginate_queryset(self, queryset, request, view=None):
            try:
                return super().paginate_queryset(queryset, request, view)
            except NotFound:
                paginator = self.django_paginator_class(queryset, self.page_size)
                try:
                    number = int(request.query_params.get(self.page_query_param, 1))
                except (TypeError, ValueError):
                    raise
                if number <= paginator.num_pages:
                    raise
                self.page = paginator.page(paginator.num_pages)
                self.request = request
                self._past_end = True
                return []

        def get_next_link(self):
            return None if getattr(self, "_past_end", False) else super().get_next_link()

        def get_previous_link(self):
            return None if getattr(self, "_past_end", False) else super().get_previous_link()

    qs = events_for(request.user).select_related("camera", "branch", "clip").order_by("-occurred_at")

    paginator = EmptyPagePagination()
    paginator.page_size = 20
    page = paginator.paginate_queryset(qs, request)
    ser = EventSerializer(page, many=True)
    return paginator.get_paginated_response(ser.data)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def event_detail(request, event_id):
    qs = events_for(request.user).select_related("camera", "branch", "clip")
    event = get_object_or_404(qs, event_id=event_id)
    return Response(EventSerializer(event).data)


@api_view(["POST", "DELETE"])
@permission_classes([IsAuthenticated])
def false_alarm(request, event_id):
    qs = events_for(request.user)
    event = get_object_or_404(qs, event_id=event_id)

    if request.method == "POST":
        event.status = "false_alarm"
        event.save(update_fields=["status"])
        Feedback.objects.update_or_create(
            event=event, user=request.user,
            defaults={"is_false_alarm": True},
        )
    else:
        event.status = "new"
        event.save(update_fields=["status"])
        Feedback.objects.filter(event=event, user=request.user).delete()

    return Response(EventSerializer(event).data)


# ---------------------------------------------------------------------------
# Devices (push tokens)
# ---------------------------------------------------------------------------

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def device_register(request):
    ser = PushTokenSerializer(data=request.data, context={"request": request})
    ser.is_valid(raise_exception=True)
    ser.save()
    return Response(ser.data, status=status.HTTP_201_CREATED)
