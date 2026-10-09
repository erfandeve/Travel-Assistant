from django.urls import path
from rest_framework.routers import SimpleRouter

from . import admin_api, views

router = SimpleRouter()
router.register("chat/conversations", views.ConversationViewSet, basename="conversation")
router.register(
    "admin/conversations", admin_api.AdminConversationViewSet, basename="admin-conversation"
)
router.register("admin/prompts", admin_api.SystemPromptViewSet, basename="admin-prompt")

urlpatterns = [
    path("chat/stream/", views.ChatStreamView.as_view(), name="chat-stream"),
    path("chat/suggestions/", views.SuggestionsView.as_view(), name="chat-suggestions"),
    path("admin/stats/", admin_api.AdminStatsView.as_view(), name="admin-stats"),
    *router.urls,
]
