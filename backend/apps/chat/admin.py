from django.contrib import admin

from .models import Conversation, Message, SystemPrompt


class MessageInline(admin.TabularInline):
    model = Message
    extra = 0
    fields = ["role", "content", "status", "total_tokens", "cost_usd", "created_at"]
    readonly_fields = fields
    can_delete = False


@admin.register(Conversation)
class ConversationAdmin(admin.ModelAdmin):
    list_display = ["title", "user", "message_count", "is_pinned", "updated_at"]
    search_fields = ["title"]
    inlines = [MessageInline]


@admin.register(Message)
class MessageAdmin(admin.ModelAdmin):
    list_display = [
        "conversation",
        "role",
        "status",
        "model",
        "total_tokens",
        "cost_usd",
        "created_at",
    ]
    list_filter = ["role", "status", "model"]
    readonly_fields = [f.name for f in Message._meta.fields]


@admin.register(SystemPrompt)
class SystemPromptAdmin(admin.ModelAdmin):
    list_display = ["version", "is_active", "note", "created_by", "created_at"]
