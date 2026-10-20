from rest_framework import mixins, serializers, viewsets
from rest_framework.permissions import AllowAny
from rest_framework.throttling import ScopedRateThrottle

from .models import ContactMessage
from .permissions import IsAdminRole


class ContactMessageSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    # Honeypot: real visitors never see or fill this field.
    website = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = ContactMessage
        fields = ["id", "name", "contact", "subject", "message", "is_read", "created_at", "website"]
        read_only_fields = ["id", "is_read", "created_at"]

    def validate_message(self, value):
        if len(value.strip()) < 10:
            raise serializers.ValidationError("پیام باید حداقل ۱۰ نویسه باشد.")
        return value.strip()

    def validate(self, attrs):
        if attrs.pop("website", ""):
            raise serializers.ValidationError("ارسال پیام انجام نشد.")
        return attrs


class ContactMessageCreateView(mixins.CreateModelMixin, viewsets.GenericViewSet):
    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "contact"
    serializer_class = ContactMessageSerializer
    queryset = ContactMessage.objects.none()


class AdminContactMessageSerializer(ContactMessageSerializer):
    class Meta(ContactMessageSerializer.Meta):
        read_only_fields = ["id", "name", "contact", "subject", "message", "created_at"]


class AdminContactMessageViewSet(
    mixins.ListModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    permission_classes = [IsAdminRole]
    serializer_class = AdminContactMessageSerializer
    http_method_names = ["get", "patch", "delete"]

    def get_queryset(self):
        qs = ContactMessage.objects.all()
        if self.request.query_params.get("unread") in ("1", "true"):
            qs = qs.filter(is_read=False)
        return qs
