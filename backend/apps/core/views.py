from django.conf import settings
from django.db import connection
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(responses={200: dict})
    def get(self, request):
        try:
            connection.ensure_connection()
            connection.connection.admin.command("ping")
            db_ok = True
        except Exception:  # noqa: BLE001 - health endpoint must never raise
            db_ok = False
        return Response({"status": "ok" if db_ok else "degraded", "database": db_ok})


class PublicConfigView(APIView):
    """Non-secret configuration the frontend may display (e.g. the site name)."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(responses={200: dict})
    def get(self, request):
        return Response({"app_name": settings.APP_NAME})
