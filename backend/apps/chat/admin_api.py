"""Admin-only APIs: usage dashboard, read-only conversation review, system prompt versions."""

from datetime import timedelta

from django.core.cache import cache
from django.db import connection
from django.db.models import Q
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.core.permissions import IsAdminRole
from apps.places.models import Place, PlaceStatus

from .ai.prompts import ACTIVE_PROMPT_CACHE_KEY, default_prompt
from .models import Conversation, Message, SystemPrompt
from .serializers import AdminMessageSerializer

TEHRAN = "Asia/Tehran"


# --- Dashboard ------------------------------------------------------------------------------


def _daily_series(days: int) -> list[dict]:
    """Per-day (Tehran) message counts, tokens and cost, computed inside MongoDB."""
    since = timezone.now() - timedelta(days=days)
    pipeline = [
        {"$match": {"created_at": {"$gte": since}}},
        {
            "$group": {
                "_id": {
                    "$dateToString": {
                        "format": "%Y-%m-%d",
                        "date": "$created_at",
                        "timezone": TEHRAN,
                    }
                },
                "user_messages": {"$sum": {"$cond": [{"$eq": ["$role", "user"]}, 1, 0]}},
                "conversations": {"$addToSet": "$conversation_id"},
                "input_tokens": {"$sum": {"$ifNull": ["$input_tokens", 0]}},
                "output_tokens": {"$sum": {"$ifNull": ["$output_tokens", 0]}},
                "cost_usd": {"$sum": {"$ifNull": ["$cost_usd", 0]}},
                "errors": {"$sum": {"$cond": [{"$eq": ["$status", "error"]}, 1, 0]}},
            }
        },
        {"$sort": {"_id": 1}},
    ]
    rows = {
        r["_id"]: r for r in connection.get_collection(Message._meta.db_table).aggregate(pipeline)
    }
    today = timezone.localtime(timezone.now()).date()
    series = []
    for offset in range(days - 1, -1, -1):
        day = (today - timedelta(days=offset)).isoformat()
        r = rows.get(day, {})
        series.append(
            {
                "date": day,
                "user_messages": r.get("user_messages", 0),
                "conversations": len(r.get("conversations", [])),
                "input_tokens": r.get("input_tokens", 0),
                "output_tokens": r.get("output_tokens", 0),
                "cost_usd": round(r.get("cost_usd", 0.0), 4),
                "errors": r.get("errors", 0),
            }
        )
    return series


class AdminStatsView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(parameters=[OpenApiParameter("days", int)], responses={200: dict})
    def get(self, request):
        try:
            days = min(max(int(request.query_params.get("days", 14)), 1), 90)
        except ValueError:
            days = 14
        series = _daily_series(days)
        top_places = Place.objects.approved().order_by("-ai_recommendation_count")[:5]
        return Response(
            {
                "users": {
                    "total": User.objects.count(),
                    "business_owners": User.objects.filter(role="business_owner").count(),
                    "new_last_7_days": User.objects.filter(
                        date_joined__gte=timezone.now() - timedelta(days=7)
                    ).count(),
                },
                "places": {
                    "total": Place.objects.count(),
                    "approved": Place.objects.filter(status=PlaceStatus.APPROVED).count(),
                    "pending": Place.objects.filter(status=PlaceStatus.PENDING).count(),
                    "rejected": Place.objects.filter(status=PlaceStatus.REJECTED).count(),
                    "suspended": Place.objects.filter(status=PlaceStatus.SUSPENDED).count(),
                },
                "chat": {
                    "conversations_total": Conversation.objects.count(),
                    "messages_period": sum(d["user_messages"] for d in series),
                    "tokens_period": sum(d["input_tokens"] + d["output_tokens"] for d in series),
                    "cost_usd_period": round(sum(d["cost_usd"] for d in series), 4),
                    "errors_period": sum(d["errors"] for d in series),
                },
                "series": series,
                "top_recommended": [
                    {
                        "id": str(p.pk),
                        "slug": p.slug,
                        "name": p.name,
                        "count": p.ai_recommendation_count,
                    }
                    for p in top_places
                    if p.ai_recommendation_count
                ],
            }
        )


# --- Conversations (read-only review) --------------------------------------------------------


class AdminConversationSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    user_display = serializers.SerializerMethodField()
    total_tokens = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = [
            "id",
            "title",
            "user_display",
            "message_count",
            "total_tokens",
            "created_at",
            "updated_at",
        ]

    def get_user_display(self, obj) -> str:
        return str(obj.user)

    def get_total_tokens(self, obj) -> int:
        return sum(obj.messages.values_list("total_tokens", flat=True))


class AdminConversationViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    permission_classes = [IsAdminRole]
    serializer_class = AdminConversationSerializer

    @extend_schema(
        parameters=[
            OpenApiParameter("q", str, description="عنوان یا ایمیل/موبایل کاربر"),
            OpenApiParameter("has_errors", bool),
        ]
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        qs = Conversation.objects.select_related("user").order_by("-updated_at")
        params = self.request.query_params
        if q := params.get("q", "").strip():
            user_ids = list(
                User.objects.filter(
                    Q(email__icontains=q) | Q(phone__icontains=q) | Q(name__icontains=q)
                ).values_list("pk", flat=True)
            )
            qs = qs.filter(Q(title__icontains=q) | Q(user_id__in=user_ids))
        if params.get("has_errors") in ("1", "true"):
            ids = Message.objects.filter(status="error").values_list("conversation_id", flat=True)
            qs = qs.filter(pk__in=list(set(ids)))
        return qs

    def retrieve(self, request, *args, **kwargs):
        conversation = self.get_object()
        data = self.get_serializer(conversation).data
        data["messages"] = AdminMessageSerializer(
            conversation.messages.order_by("created_at", "pk"), many=True
        ).data
        data["user_email"] = conversation.user.email
        data["user_phone"] = conversation.user.phone
        return Response(data)


# --- System prompt versions ------------------------------------------------------------------


class SystemPromptSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    created_by_display = serializers.SerializerMethodField()
    activate = serializers.BooleanField(write_only=True, default=True)

    class Meta:
        model = SystemPrompt
        fields = [
            "id",
            "version",
            "content",
            "note",
            "is_active",
            "created_by_display",
            "created_at",
            "activate",
        ]
        read_only_fields = ["version", "is_active", "created_at"]

    def get_created_by_display(self, obj) -> str | None:
        return str(obj.created_by) if obj.created_by_id else None

    def validate_content(self, value):
        value = value.strip()
        if len(value) < 50:
            raise serializers.ValidationError("پرامپت بیش از حد کوتاه است.")
        if len(value) > 20000:
            raise serializers.ValidationError(
                "پرامپت بیش از حد طولانی است (حداکثر ۲۰٬۰۰۰ کاراکتر)."
            )
        return value


def activate_prompt(prompt: SystemPrompt) -> None:
    SystemPrompt.objects.exclude(pk=prompt.pk).filter(is_active=True).update(is_active=False)
    if not prompt.is_active:
        prompt.is_active = True
        prompt.save(update_fields=["is_active"])
    cache.delete(ACTIVE_PROMPT_CACHE_KEY)


class SystemPromptViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Prompts are append-only: editing creates a new version; any version can be re-activated."""

    permission_classes = [IsAdminRole]
    serializer_class = SystemPromptSerializer
    queryset = SystemPrompt.objects.all().order_by("-version")
    pagination_class = None

    def perform_create(self, serializer):
        latest = SystemPrompt.objects.order_by("-version").first()
        activate = serializer.validated_data.pop("activate", True)
        prompt = serializer.save(
            version=(latest.version + 1) if latest else 1, created_by=self.request.user
        )
        if activate:
            activate_prompt(prompt)

    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        prompt = self.get_object()
        activate_prompt(prompt)
        return Response(self.get_serializer(prompt).data)

    @action(detail=False, methods=["get"])
    def default(self, request):
        """The bundled default prompt (used when no version is active)."""
        return Response({"content": default_prompt()})

    @action(detail=False, methods=["post"], url_path="use-default")
    def use_default(self, request):
        SystemPrompt.objects.filter(is_active=True).update(is_active=False)
        cache.delete(ACTIVE_PROMPT_CACHE_KEY)
        return Response(status=status.HTTP_204_NO_CONTENT)
