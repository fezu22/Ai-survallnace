from django.contrib import admin
from django.urls import path, include
from core.urls import app_patterns, edge_patterns, web_patterns

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include(app_patterns)),
    path("v1/edge/", include(edge_patterns)),
    path("web/", include(web_patterns)),
]
