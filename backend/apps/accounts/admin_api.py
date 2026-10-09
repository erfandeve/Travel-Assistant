"""Admin-only user management API (/api/v1/admin/users/)."""

from django.db.models import Q
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, serializers, viewsets
from rest_framework.exceptions import ValidationError

from apps.core.permissions import IsAdminRole

from .models import Role, User


class AdminUserSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    place_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "phone",
            "username",
            "name",
            "avatar",
            "role",
            "is_active",
            "date_joined",
            "last_login",
            "place_count",
        ]
        read_only_fields = [
            "id",
            "email",
            "phone",
            "username",
            "avatar",
            "date_joined",
            "last_login",
        ]

    def get_place_count(self, obj):
        return obj.places.count()


class AdminUserViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = AdminUserSerializer
    permission_classes = [IsAdminRole]
    http_method_names = ["get", "patch", "head", "options"]

    @extend_schema(
        parameters=[
            OpenApiParameter("q", str),
            OpenApiParameter("role", str, enum=[r.value for r in Role]),
            OpenApiParameter("is_active", bool),
        ]
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        qs = User.objects.all().order_by("-date_joined")
        params = self.request.query_params
        if q := params.get("q"):
            qs = qs.filter(
                Q(email__icontains=q)
                | Q(phone__icontains=q)
                | Q(name__icontains=q)
                | Q(username__icontains=q)
            )
        if role := params.get("role"):
            qs = qs.filter(role=role)
        if (active := params.get("is_active")) is not None:
            qs = qs.filter(is_active=active in ("1", "true"))
        return qs

    def perform_update(self, serializer):
        target = serializer.instance
        if target.pk == self.request.user.pk and (
            serializer.validated_data.get("role", Role.ADMIN) != Role.ADMIN
            or serializer.validated_data.get("is_active", True) is False
        ):
            raise ValidationError("نمی‌توانید نقش مدیریتی یا حساب خودتان را غیرفعال کنید.")
        user = serializer.save()
        if user.role != Role.ADMIN and user.is_staff and not user.is_superuser:
            user.is_staff = False
            user.save(update_fields=["is_staff"])
