from django.conf import settings
from rest_framework import serializers

from .models import Conversation, Message


class MessageSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = Message
        fields = [
            "id",
            "role",
            "content",
            "blocks",
            "suggestions",
            "status",
            "error_code",
            "created_at",
        ]


class AdminMessageSerializer(MessageSerializer):
    """Adds the audit/usage fields admins need for quality review."""

    class Meta(MessageSerializer.Meta):
        fields = [
            *MessageSerializer.Meta.fields,
            "intent",
            "tool_calls",
            "validation_issues",
            "model",
            "input_tokens",
            "cached_tokens",
            "output_tokens",
            "reasoning_tokens",
            "total_tokens",
            "cost_usd",
            "latency_ms",
        ]


class ConversationSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = Conversation
        fields = [
            "id",
            "title",
            "is_pinned",
            "message_count",
            "created_at",
            "updated_at",
            "last_message_at",
        ]
        read_only_fields = ["message_count", "created_at", "updated_at", "last_message_at"]

    def validate_title(self, value):
        value = " ".join(value.split())
        if not value:
            raise serializers.ValidationError("عنوان نمی‌تواند خالی باشد.")
        return value[:120]


class ConversationDetailSerializer(ConversationSerializer):
    messages = serializers.SerializerMethodField()

    class Meta(ConversationSerializer.Meta):
        fields = [*ConversationSerializer.Meta.fields, "messages"]

    def get_messages(self, obj) -> list[dict]:
        messages = obj.messages.order_by("-created_at", "-pk")[:200]
        return MessageSerializer(reversed(list(messages)), many=True).data


class StreamRequestSerializer(serializers.Serializer):
    conversation_id = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    content = serializers.CharField(required=False, allow_blank=True, trim_whitespace=True)
    regenerate_message_id = serializers.CharField(required=False, allow_null=True, allow_blank=True)

    def validate(self, attrs):
        content = (attrs.get("content") or "").strip()
        if not attrs.get("regenerate_message_id"):
            if not content:
                raise serializers.ValidationError({"content": "پیام خالی است."})
            if len(content) > settings.CHAT_MAX_MESSAGE_CHARS:
                raise serializers.ValidationError(
                    {
                        "content": f"پیام حداکثر {settings.CHAT_MAX_MESSAGE_CHARS} کاراکتر می‌تواند باشد."
                    }
                )
        attrs["content"] = content
        return attrs
