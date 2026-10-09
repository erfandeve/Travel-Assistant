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
            "updated_at",
        ]
        read_only_fields = ["updated_at"]

    def validate(self, attrs):
        candidate = SiteSettings(**{**self._current(), **attrs})
        try:
            candidate.clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return attrs

    def _current(self):
        return {f: getattr(self.instance, f) for f in self.Meta.fields if f != "updated_at"}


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
