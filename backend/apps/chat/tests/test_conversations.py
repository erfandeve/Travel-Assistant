import pytest

from apps.chat.models import Conversation, Message

pytestmark = pytest.mark.django_db

URL = "/api/v1/chat/conversations/"


@pytest.fixture
def setup(make_user):
    alice, bob = make_user(email="a@example.com"), make_user(email="b@example.com")
    c1 = Conversation.objects.create(user=alice, title="سفر گرگان")
    c2 = Conversation.objects.create(user=alice, title="برگر تهران", is_pinned=True)
    Conversation.objects.create(user=bob, title="خصوصی باب")
    Message.objects.create(conversation=c1, role="user", content="سلام")
    return alice, bob, c1, c2


def test_list_is_private_pinned_first_and_searchable(auth_api, setup):
    alice, _bob, _c1, _c2 = setup
    client = auth_api(alice)
    titles = [c["title"] for c in client.get(URL).data["results"]]
    assert titles == ["برگر تهران", "سفر گرگان"]
    assert [c["title"] for c in client.get(URL, {"q": "گرگان"}).data["results"]] == ["سفر گرگان"]


def test_detail_rename_pin_delete(auth_api, setup):
    alice, _bob, c1, _c2 = setup
    client = auth_api(alice)
    detail = client.get(f"{URL}{c1.pk}/").data
    assert detail["messages"][0]["content"] == "سلام"
    assert "tool_calls" not in detail["messages"][0]  # audit fields are admin-only
    res = client.patch(
        f"{URL}{c1.pk}/", {"title": "  سفر   سه‌روزه ", "is_pinned": True}, format="json"
    )
    assert res.data["title"] == "سفر سه‌روزه" and res.data["is_pinned"] is True
    assert client.patch(f"{URL}{c1.pk}/", {"title": " "}, format="json").status_code == 400
    assert client.delete(f"{URL}{c1.pk}/").status_code == 204
    assert not Message.objects.filter(conversation_id=c1.pk).exists()


def test_other_users_cannot_access(auth_api, setup):
    _alice, bob, c1, _c2 = setup
    client = auth_api(bob)
    assert client.get(f"{URL}{c1.pk}/").status_code == 404
    assert client.patch(f"{URL}{c1.pk}/", {"title": "هک"}, format="json").status_code == 404
    assert client.delete(f"{URL}{c1.pk}/").status_code == 404


def test_suggestions_endpoint(api, make_place, geo):
    make_place(city=geo["gorgan"])
    data = api.get("/api/v1/chat/suggestions/").data
    assert "گرگان" in data["cities"]
    assert any("گرگان" in p for p in data["prompts"])


def test_stale_streaming_messages_are_marked_interrupted(auth_api, make_user):
    from datetime import timedelta

    from django.utils import timezone

    user = make_user(email="s@example.com")
    conv = Conversation.objects.create(user=user, title="t")
    stale = Message.objects.create(conversation=conv, role="assistant", status="streaming")
    Message.objects.filter(pk=stale.pk).update(created_at=timezone.now() - timedelta(hours=1))
    fresh = Message.objects.create(conversation=conv, role="assistant", status="streaming")

    data = auth_api(user).get(f"{URL}{conv.pk}/").data
    statuses = {m["id"]: (m["status"], m["error_code"]) for m in data["messages"]}
    assert statuses[str(stale.pk)] == ("error", "interrupted")
    assert statuses[str(fresh.pk)] == ("streaming", "")
