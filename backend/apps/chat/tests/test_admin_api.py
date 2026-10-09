import pytest

from apps.accounts.models import Role
from apps.chat.ai.prompts import active_prompt, default_prompt
from apps.chat.models import Conversation, Message, SystemPrompt
from apps.core.models import SiteSettings

pytestmark = pytest.mark.django_db

PROMPT = "تو یک دستیار سفر هستی. " * 5


@pytest.fixture
def admin(make_user):
    return make_user(email="boss@example.com", role=Role.ADMIN)


@pytest.fixture
def user(make_user):
    return make_user(email="u@example.com", name="سارا")


def test_admin_endpoints_reject_non_admins(auth_api, user):
    client = auth_api(user)
    for url in ("/api/v1/admin/stats/", "/api/v1/admin/conversations/", "/api/v1/admin/prompts/"):
        assert client.get(url).status_code == 403, url


def test_stats_aggregates_usage_by_day(auth_api, admin, user, make_place):
    make_place(status="pending")
    make_place(ai_recommendation_count=4, name="محبوب")
    conv = Conversation.objects.create(user=user, title="t")
    Message.objects.create(conversation=conv, role="user", content="سلام")
    Message.objects.create(
        conversation=conv, role="assistant", input_tokens=1000, output_tokens=200, cost_usd=0.01
    )
    Message.objects.create(conversation=conv, role="assistant", status="error")
    data = auth_api(admin).get("/api/v1/admin/stats/", {"days": 7}).data
    assert data["places"]["pending"] == 1
    assert data["users"]["total"] >= 2
    assert len(data["series"]) == 7
    today = data["series"][-1]
    assert today["user_messages"] == 1
    assert today["conversations"] == 1
    assert today["input_tokens"] == 1000 and today["output_tokens"] == 200
    assert today["errors"] == 1
    assert data["chat"]["cost_usd_period"] == pytest.approx(0.01)
    assert data["top_recommended"][0]["name"] == "محبوب"


def test_admin_conversation_review_includes_audit_fields(auth_api, admin, user):
    conv = Conversation.objects.create(user=user, title="سفر گرگان")
    Message.objects.create(
        conversation=conv,
        role="assistant",
        content="x",
        tool_calls=[{"name": "search_places"}],
        validation_issues=[{"code": "unknown_place"}],
        total_tokens=50,
    )
    client = auth_api(admin)
    listing = client.get("/api/v1/admin/conversations/", {"q": "u@example"}).data
    assert listing["results"][0]["title"] == "سفر گرگان"
    detail = client.get(f"/api/v1/admin/conversations/{conv.pk}/").data
    message = detail["messages"][0]
    assert message["tool_calls"][0]["name"] == "search_places"
    assert message["validation_issues"][0]["code"] == "unknown_place"
    assert detail["total_tokens"] == 50
    # read-only
    assert client.delete(f"/api/v1/admin/conversations/{conv.pk}/").status_code == 405


def test_prompt_versions_and_activation(auth_api, admin):
    client = auth_api(admin)
    assert active_prompt() == (default_prompt(), None)
    v1 = client.post("/api/v1/admin/prompts/", {"content": PROMPT, "note": "اول"}, format="json")
    assert v1.status_code == 201
    assert (v1.data["version"], v1.data["is_active"]) == (1, True)
    assert active_prompt() == (PROMPT.strip(), 1)

    v2 = client.post(
        "/api/v1/admin/prompts/", {"content": PROMPT + "نسخه دو", "activate": False}, format="json"
    ).data
    assert v2["version"] == 2
    assert active_prompt()[1] == 1  # not activated

    client.post(f"/api/v1/admin/prompts/{v2['id']}/activate/")
    assert active_prompt()[1] == 2
    assert SystemPrompt.objects.filter(is_active=True).count() == 1

    client.post("/api/v1/admin/prompts/use-default/")
    assert active_prompt() == (default_prompt(), None)
    assert (
        client.post("/api/v1/admin/prompts/", {"content": "کوتاه"}, format="json").status_code
        == 400
    )


def test_ai_settings_override_and_validation(auth_api, admin, settings):
    settings.OPENAI_MODEL = "gpt-6.1-sol"
    client = auth_api(admin)
    data = client.get("/api/v1/admin/settings/").data
    assert data["effective_ai"]["model"] == "gpt-6.1-sol"
    res = client.patch(
        "/api/v1/admin/settings/",
        {"ai_model": "gpt-6-luna", "ai_reasoning_effort": "MEDIUM", "ai_daily_message_limit": 30},
        format="json",
    )
    assert res.status_code == 200, res.data
    assert res.data["effective_ai"]["model"] == "gpt-6-luna"
    assert res.data["effective_ai"]["reasoning_effort"] == "medium"
    assert SiteSettings.get().ai_daily_message_limit == 30
    for bad in (
        {"ai_reasoning_effort": "turbo"},
        {"ai_model": "bad model!"},
        {"ai_temperature": 5},
    ):
        assert client.patch("/api/v1/admin/settings/", bad, format="json").status_code == 400
    # clearing the override falls back to env
    client.patch("/api/v1/admin/settings/", {"ai_model": ""}, format="json")
    assert client.get("/api/v1/admin/settings/").data["effective_ai"]["model"] == "gpt-6.1-sol"
