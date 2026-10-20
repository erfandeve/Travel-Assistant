from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.routers import SimpleRouter

from apps.core.contact import AdminContactMessageViewSet, ContactMessageCreateView
from apps.core.settings_api import SiteSettingsView
from apps.core.views import HealthView, PublicConfigView

admin.site.site_header = f"مدیریت {settings.APP_NAME}"
admin.site.site_title = settings.APP_NAME

contact_router = SimpleRouter()
contact_router.register("contact", ContactMessageCreateView, basename="contact")
contact_router.register(
    "admin/contact-messages", AdminContactMessageViewSet, basename="admin-contact"
)

api_v1 = [
    path("health/", HealthView.as_view(), name="health"),
    path("config/", PublicConfigView.as_view(), name="public-config"),
    path("auth/", include("apps.accounts.urls")),
    path("admin/settings/", SiteSettingsView.as_view(), name="admin-settings"),
    path("", include("apps.places.urls")),
    path("", include("apps.chat.urls")),
    *contact_router.urls,
]

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/v1/", include(api_v1)),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger"),
]

if settings.SERVE_MEDIA:
    urlpatterns += [
        re_path(
            rf"^{settings.MEDIA_URL.strip('/')}/(?P<path>.*)$",
            serve,
            {"document_root": settings.MEDIA_ROOT},
        )
    ]
