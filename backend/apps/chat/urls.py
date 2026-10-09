from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("chat/conversations", views.ConversationViewSet, basename="conversation")

urlpatterns = [
    path("chat/stream/", views.ChatStreamView.as_view(), name="chat-stream"),
    path("chat/suggestions/", views.SuggestionsView.as_view(), name="chat-suggestions"),
    *router.urls,
]
