from django.urls import path
from . import views_app as app
from . import views_edge as edge

app_patterns = [
    path("auth/login", app.login),
    path("auth/refresh", app.token_refresh),
    path("me", app.me),
    path("events", app.event_list),
    path("events/<uuid:event_id>", app.event_detail),
    path("events/<uuid:event_id>/false-alarm", app.false_alarm),
    path("devices", app.device_register),
]

edge_patterns = [
    path("config", edge.edge_config),
    path("heartbeat", edge.edge_heartbeat),
    path("uploads", edge.edge_uploads),
    path("events", edge.edge_events),
    path("feedback", edge.edge_feedback),
]
