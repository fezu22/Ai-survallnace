from django.urls import path
from . import views_app as app
from . import views_edge as edge
from . import views_web as web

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

web_patterns = [
    path("login", web.login_view, name="web_login"),
    path("logout", web.logout_view, name="web_logout"),
    path("events", web.event_list_view, name="web_event_list"),
    path("events/<uuid:event_id>", web.event_detail_view, name="web_event_detail"),
    path("events/<uuid:event_id>/false-alarm", web.false_alarm_view, name="web_false_alarm"),
]
