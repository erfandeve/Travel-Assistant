from django.core.exceptions import ValidationError as DjangoValidationError
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import SiteSettings
from .permissions import IsAdminRole


class SiteSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = SiteSettings
        fields = [
            "ranking_weight_admin",
            "ranking_weight_user",
            "ranking_weight_featured",
            "rating_prior_mean",
            "rating_prior_weight",
            "ai_model",
            "ai_summary_model",
            "ai_reasoning_effort",
            "ai_temperature",
            "ai_max_output_tokens",
            "ai_max_tool_rounds",
            "ai_daily_message_limit",
            "effective_ai",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]
        extra_kwargs = {
            "ai_temperature": {"min_value": 0, "max_value": 2},
            "ai_max_output_tokens": {"min_value": 500, "max_value": 64000},
            "ai_max_tool_rounds": {"min_value": 1, "max_value": 12},
            "ai_daily_message_limit": {"min_value": 1, "max_value": 10000},
        }

    effective_ai = serializers.SerializerMethodField()

    def get_effective_ai(self, obj) -> dict:
        """What is actually used right now (admin override or environment default)."""
        from apps.chat.ai.config import get_ai_config

        c = get_ai_config()
        return {
            "model": c.model,
            "summary_model": c.summary_model,
            "reasoning_effort": c.reasoning_effort,
            "temperature": c.temperature,
            "max_output_tokens": c.max_output_tokens,
            "max_tool_rounds": c.max_tool_rounds,
            "daily_message_limit": c.daily_message_limit,
            "api_key_configured": c.is_configured,
        }

    def validate_ai_reasoning_effort(self, value):
        from apps.chat.ai.config import REASONING_EFFORTS

        value = (value or "").strip().lower()
        if value and value not in REASONING_EFFORTS:
            raise serializers.ValidationError("سطح استدلال نامعتبر است.")
        return value

    def validate_ai_model(self, value):
        value = (value or "").strip()
        if value and not all(ch.isalnum() or ch in "-._:" for ch in value):
            raise serializers.ValidationError("نام مدل نامعتبر است.")
        return value

    validate_ai_summary_model = validate_ai_model

    def validate(self, attrs):
        ranking = {k: v for k, v in attrs.items() if k.startswith(("ranking_", "rating_"))}
        candidate = SiteSettings(**{**self._current(), **ranking})
        try:
            candidate.clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return attrs

    def _current(self):
        fields = [f for f in self.Meta.fields if f.startswith(("ranking_", "rating_"))]
        return {f: getattr(self.instance, f) for f in fields}


class SiteSettingsView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(responses=SiteSettingsSerializer)
    def get(self, request):
        return Response(SiteSettingsSerializer(SiteSettings.get()).data)

    @extend_schema(request=SiteSettingsSerializer, responses=SiteSettingsSerializer)
    def patch(self, request):
        instance = SiteSettings.objects.get(pk=SiteSettings.get().pk)
        serializer = SiteSettingsSerializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()  # post_save recomputes every place's rank_score
        return Response(serializer.data)
