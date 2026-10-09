from datetime import timedelta

from django.core.cache import cache
from django.core.handlers.asgi import ASGIRequest
from django.db.models import Q
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, renderers, status, viewsets
from rest_framework.exceptions import Throttled, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.core.ids import parse_object_id
from apps.places.models import City, Place

from .ai.config import get_ai_config
from .ai.gateway import AIError, OpenAIGateway
from .ai.memory import title_from_message
from .ai.orchestrator import start_turn
from .models import Conversation, Message, MessageRole, MessageStatus
from .serializers import (
    ConversationDetailSerializer,
    ConversationSerializer,
    StreamRequestSerializer,
)
from .sse import async_stream, sync_stream

STREAM_LOCK_SECONDS = 300


class EventStreamRenderer(renderers.BaseRenderer):
    """Lets DRF accept `Accept: text/event-stream`; pre-stream errors are rendered as JSON."""

    media_type = "text/event-stream"
    format = "sse"
    charset = "utf-8"

    def render(self, data, accepted_media_type=None, renderer_context=None):
        return renderers.JSONRenderer().render(data)


class ConversationViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "retrieve":
            return ConversationDetailSerializer
        return ConversationSerializer

    @extend_schema(parameters=[OpenApiParameter("q", str, description="جستجو در عنوان گفتگوها")])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def retrieve(self, request, *args, **kwargs):
        expire_stale_streams(self.get_object())
        return super().retrieve(request, *args, **kwargs)

    def get_queryset(self):
        qs = Conversation.objects.filter(user=self.request.user).order_by(
            "-is_pinned", "-updated_at"
        )
        if q := self.request.query_params.get("q", "").strip():
            qs = qs.filter(Q(title__icontains=q))
        return qs


STALE_STREAM_AFTER = timedelta(minutes=10)


def expire_stale_streams(conversation: Conversation) -> int:
    """Mark answers left in "streaming" (e.g. the server restarted mid-answer) as failed."""
    from django.utils import timezone

    return conversation.messages.filter(
        status=MessageStatus.STREAMING, created_at__lt=timezone.now() - STALE_STREAM_AFTER
    ).update(status=MessageStatus.ERROR, error_code="interrupted")


def _daily_count(user) -> int:
    from django.utils import timezone

    since = timezone.now() - timedelta(hours=24)
    conversation_ids = list(Conversation.objects.filter(user=user).values_list("pk", flat=True))
    return Message.objects.filter(
        conversation_id__in=conversation_ids, role=MessageRole.USER, created_at__gte=since
    ).count()


class ChatStreamView(APIView):
    """POST a user message (or a regenerate request) and receive the answer as SSE.

    Events: ``meta``, ``status``, ``delta``, ``block``, ``suggestions``, ``done``, ``error``.
    """

    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "chat"
    renderer_classes = [renderers.JSONRenderer, EventStreamRenderer]

    @extend_schema(request=StreamRequestSerializer, responses={200: str})
    def post(self, request):
        serializer = StreamRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        user = request.user

        config = get_ai_config()
        if (
            not data.get("regenerate_message_id")
            and _daily_count(user) >= config.daily_message_limit
        ):
            raise Throttled(
                detail="به سقف پیام‌های روزانه رسیده‌اید. لطفاً فردا دوباره سر بزنید.",
                wait=None,
            )
        try:
            gateway = OpenAIGateway(config)
        except AIError as exc:
            return Response(
                {"detail": exc.user_message, "code": exc.code},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        lock_key = f"chat-stream-lock:{user.pk}"
        if not cache.add(lock_key, 1, STREAM_LOCK_SECONDS):
            return Response(
                {
                    "detail": "یک پاسخ دیگر در حال تولید است. صبر کنید تمام شود یا آن را متوقف کنید.",
                    "code": "stream_in_progress",
                },
                status=status.HTTP_409_CONFLICT,
            )

        try:
            conversation, content, reuse = self._prepare(user, data)
        except Exception:
            cache.delete(lock_key)
            raise

        context = {"request": request}

        def make_events(is_cancelled):
            turn = start_turn(
                conversation=conversation,
                content=content,
                config=config,
                gateway=gateway,
                serializer_context=context,
                is_cancelled=is_cancelled,
                reuse_user_message=reuse,
            )
            return turn.run()

        def release():
            cache.delete(lock_key)

        if isinstance(request._request, ASGIRequest):
            body = async_stream(make_events, release)
        else:
            body = sync_stream(make_events(lambda: False), release)

        response = StreamingHttpResponse(body, content_type="text/event-stream; charset=utf-8")
        response["Cache-Control"] = "no-cache, no-transform"
        response["X-Accel-Buffering"] = "no"
        return response

    def _prepare(self, user, data):
        conversation = None
        if conversation_id := data.get("conversation_id"):
            conversation = get_object_or_404(
                Conversation, pk=parse_object_id(conversation_id), user=user
            )

        if regenerate_id := data.get("regenerate_message_id"):
            if conversation is None:
                raise ValidationError({"conversation_id": "برای تولید دوباره، گفتگو را مشخص کنید."})
            target = get_object_or_404(
                Message,
                pk=parse_object_id(regenerate_id),
                conversation=conversation,
                role=MessageRole.ASSISTANT,
            )
            last_assistant = (
                conversation.messages.filter(role=MessageRole.ASSISTANT)
                .order_by("-created_at")
                .first()
            )
            if last_assistant is None or last_assistant.pk != target.pk:
                raise ValidationError("فقط آخرین پاسخ را می‌توان دوباره تولید کرد.")
            user_message = (
                conversation.messages.filter(
                    role=MessageRole.USER, created_at__lte=target.created_at
                )
                .order_by("-created_at")
                .first()
            )
            if user_message is None:
                raise ValidationError("پیام کاربر برای این پاسخ پیدا نشد.")
            target.delete()
            Conversation.objects.filter(pk=conversation.pk).update(
                message_count=max(conversation.message_count - 1, 0)
            )
            return conversation, user_message.content, user_message

        content = data["content"]
        if conversation is None:
            conversation = Conversation.objects.create(user=user, title=title_from_message(content))
        return conversation, content, None


class SuggestionsView(APIView):
    """Starter prompts for an empty chat, based on cities we actually have data for."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(responses={200: dict})
    def get(self, request):
        cities = _cities_with_data()
        prompts = []
        if "گرگان" in cities:
            prompts.append(
                "می‌خوام سه روز برم گرگان، ۱۰ میلیون تومان پول دارم، ماشین و خونه دارم. "
                "فقط برنامه‌ی تفریحی و غذایی بریز، بیشتر دوست دارم تفریح کنم تا غذا خوردن."
            )
        if "تهران" in cities:
            prompts += [
                "تهران زندگی می‌کنم، دلم برگر می‌خواد، کجاها خوبه؟",
                "یه کافه‌ی دنج برای کار کردن توی تهران معرفی کن",
            ]
        prompts.append("برای کدوم شهرها اطلاعات داری؟")
        return Response({"prompts": prompts[:4], "cities": cities})


def _cities_with_data() -> list[str]:
    city_ids = set(Place.objects.approved().values_list("city", flat=True))
    return list(City.objects.filter(pk__in=list(city_ids)).values_list("name", flat=True))
