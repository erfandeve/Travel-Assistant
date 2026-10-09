from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel


class Conversation(TimeStampedModel):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="conversations"
    )
    title = models.CharField("عنوان", max_length=120, blank=True)
    is_pinned = models.BooleanField("سنجاق‌شده", default=False)
    # Rolling summary of messages older than the recent window (conversation memory).
    summary = models.TextField("خلاصه‌ی گفتگو", blank=True)
    summarized_message_count = models.PositiveIntegerField(default=0)
    message_count = models.PositiveIntegerField(default=0)
    last_message_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "گفتگو"
        verbose_name_plural = "گفتگوها"
        ordering = ["-is_pinned", "-updated_at"]
        indexes = [
            models.Index(fields=["user", "-is_pinned", "-updated_at"], name="conv_user_pinned"),
            models.Index(fields=["-created_at"], name="conv_created"),
        ]

    def __str__(self):
        return self.title or "گفتگوی بدون عنوان"


class MessageRole(models.TextChoices):
    USER = "user", "کاربر"
    ASSISTANT = "assistant", "دستیار"


class MessageStatus(models.TextChoices):
    COMPLETE = "complete", "کامل"
    STREAMING = "streaming", "در حال تولید"
    STOPPED = "stopped", "متوقف‌شده"
    ERROR = "error", "خطا"


class Message(models.Model):
    conversation = models.ForeignKey(
        Conversation, on_delete=models.CASCADE, related_name="messages"
    )
    role = models.CharField(max_length=10, choices=MessageRole.choices)
    content = models.TextField("متن", blank=True)
    blocks = models.JSONField("بلوک‌ها", default=list, blank=True)
    suggestions = models.JSONField("پیشنهادهای ادامه", default=list, blank=True)
    intent = models.JSONField("نیت استخراج‌شده", null=True, blank=True)
    status = models.CharField(
        max_length=12, choices=MessageStatus.choices, default=MessageStatus.COMPLETE
    )
    error_code = models.CharField(max_length=40, blank=True)
    # Audit trail for admins reviewing answer quality: [{name, arguments, result_count}]
    tool_calls = models.JSONField(default=list, blank=True)
    validation_issues = models.JSONField(default=list, blank=True)

    # Usage
    model = models.CharField(max_length=80, blank=True)
    input_tokens = models.PositiveIntegerField(default=0)
    cached_tokens = models.PositiveIntegerField(default=0)
    output_tokens = models.PositiveIntegerField(default=0)
    reasoning_tokens = models.PositiveIntegerField(default=0)
    total_tokens = models.PositiveIntegerField(default=0)
    cost_usd = models.FloatField(null=True, blank=True)
    latency_ms = models.PositiveIntegerField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = "پیام"
        verbose_name_plural = "پیام‌ها"
        # pk breaks ties: a user message and its reply can share a millisecond timestamp.
        ordering = ["created_at", "pk"]
        indexes = [
            models.Index(fields=["conversation", "created_at"], name="msg_conv_created"),
            models.Index(fields=["role", "-created_at"], name="msg_role_created"),
        ]

    def __str__(self):
        return f"{self.get_role_display()}: {self.content[:40]}"


class SystemPrompt(models.Model):
    """Versioned system prompt; exactly one active version is used for new answers."""

    version = models.PositiveIntegerField(unique=True)
    content = models.TextField("متن پرامپت")
    note = models.CharField("توضیح تغییر", max_length=200, blank=True)
    is_active = models.BooleanField(default=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "نسخه‌ی پرامپت سیستمی"
        verbose_name_plural = "نسخه‌های پرامپت سیستمی"
        ordering = ["-version"]

    def __str__(self):
        return f"v{self.version}"
