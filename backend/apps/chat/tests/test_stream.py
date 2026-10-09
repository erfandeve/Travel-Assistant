import pytest
from django.core.cache import cache

from apps.chat.ai.gateway import ai_error
from apps.chat.models import Conversation, Message, MessageStatus

from .conftest import empty_intent, read_sse, reply_json

pytestmark = pytest.mark.django_db

URL = "/api/v1/chat/stream/"

SEARCH_ARGS = {
    "city": "تهران",
    "province": None,
    "categories": None,
    "tags": ["burger"],
    "max_avg_cost": None,
    "open_at": None,
    "query": None,
    "limit": None,
}


def post(client, **body):
    return client.post(URL, body, format="json", HTTP_ACCEPT="text/event-stream")


@pytest.fixture
def user(make_user):
    return make_user(email="chat@example.com", name="سارا")


def test_requires_login(api):
    assert post(api, content="سلام").status_code == 401


def test_full_turn_with_tool_call_streams_text_and_blocks(auth_api, user, fake_gateway, make_place):
    burger = make_place(name="دود برگر", tags=["burger"], admin_score=9)
    burger.menu_items.create(name="دبل‌اسموک", price=720_000, is_signature=True)
    final = reply_json(
        text="این‌ها بهترین برگرفروشی‌های تهران هستند:",
        blocks=[
            {
                "type": "place_list",
                "title": "برگرهای تهران",
                "items": [
                    {
                        "place_id": str(burger.pk),
                        "reason": "امتیاز بالا",
                        "highlight_menu_item_id": None,
                    }
                ],
            }
        ],
        suggestions=["منوی دود برگر رو نشونم بده"],
        intent=empty_intent(city="تهران", preferences=["برگر"]),
    )
    gateway = fake_gateway([[("search_places", SEARCH_ARGS)], final])

    res = post(auth_api(user), content="تهران زندگی می‌کنم، دلم برگر می‌خواد، کجاها خوبه؟")
    assert res.status_code == 200
    assert res["Content-Type"].startswith("text/event-stream")
    events = read_sse(res)
    names = [e for e, _ in events]

    assert names[0] == "meta"
    assert "status" in names and names.index("status") < names.index("delta")
    text = "".join(d["text"] for e, d in events if e == "delta")
    assert text == "این‌ها بهترین برگرفروشی‌های تهران هستند:"
    assert sum(1 for e in names if e == "delta") > 1  # streamed in pieces
    block = next(d["block"] for e, d in events if e == "block")
    assert block["items"][0]["place"]["name"] == "دود برگر"
    assert block["items"][0]["place"]["signature_item"]["name"] == "دبل‌اسموک"
    assert names[-1] == "done"

    # Second round received the tool output; tool_choice switched to "none" only on last round.
    second = gateway.calls[1]
    outputs = [i for i in second["input_items"] if i.get("type") == "function_call_output"]
    assert "دود برگر" in outputs[0]["output"]
    assert gateway.calls[0]["tool_choice"] == "auto"

    conv = Conversation.objects.get(user=user)
    assert conv.title.startswith("تهران زندگی می‌کنم")
    assert conv.message_count == 2
    assistant = Message.objects.get(conversation=conv, role="assistant")
    assert assistant.status == MessageStatus.COMPLETE
    assert assistant.content == text
    assert assistant.blocks[0]["type"] == "place_list"
    assert assistant.suggestions == ["منوی دود برگر رو نشونم بده"]
    assert assistant.tool_calls[0]["name"] == "search_places"
    assert assistant.input_tokens == 200 and assistant.output_tokens == 100
    assert assistant.cost_usd is not None
    burger.refresh_from_db()
    assert burger.ai_recommendation_count == 1
    assert cache.get(f"chat-stream-lock:{user.pk}") is None  # lock released


def test_history_is_sent_on_follow_up(auth_api, user, fake_gateway):
    gateway = fake_gateway([reply_json("اول"), reply_json("دوم")])
    client = auth_api(user)
    first = read_sse(post(client, content="سلام"))
    conv_id = first[0][1]["conversation_id"]
    read_sse(post(client, content="ادامه بده", conversation_id=conv_id))
    history = gateway.calls[1]["input_items"]
    assert [i["role"] for i in history] == ["user", "assistant", "user"]
    assert history[1]["content"].startswith("اول")
    assert history[-1]["content"] == "ادامه بده"


def test_ai_error_is_reported_in_persian_and_saved(auth_api, user, fake_gateway):
    fake_gateway([ai_error("ai_unreachable")])
    events = read_sse(post(auth_api(user), content="سلام"))
    name, data = events[-1]
    assert name == "error"
    assert data["code"] == "ai_unreachable"
    assert "ارتباط" in data["message"]
    msg = Message.objects.get(role="assistant")
    assert msg.status == MessageStatus.ERROR and msg.error_code == "ai_unreachable"


def test_invalid_model_output_is_an_error(auth_api, user, fake_gateway):
    fake_gateway(['{"text": "ناقص"'])
    events = read_sse(post(auth_api(user), content="سلام"))
    assert events[-1][0] == "error"
    assert events[-1][1]["code"] == "ai_bad_output"


def test_tool_round_cap(auth_api, user, fake_gateway, settings):
    settings.OPENAI_MAX_TOOL_ROUNDS = 2
    gateway = fake_gateway([[("list_cities_with_data", {})], reply_json("تمام")])
    events = read_sse(post(auth_api(user), content="سلام"))
    assert events[-1][0] == "done"
    assert gateway.calls[1]["tool_choice"] == "none"


def test_token_cap_per_request(auth_api, user, fake_gateway, settings):
    settings.OPENAI_MAX_TOKENS_PER_REQUEST = 100
    fake_gateway([[("list_cities_with_data", {})], reply_json("x")])
    events = read_sse(post(auth_api(user), content="سلام"))
    assert events[-1][1]["code"] == "ai_too_long"


def test_validation_and_limits(auth_api, user, fake_gateway, settings):
    client = auth_api(user)
    fake_gateway([reply_json()])
    assert post(client, content="   ").status_code == 400
    assert post(client, content="x" * (settings.CHAT_MAX_MESSAGE_CHARS + 1)).status_code == 400

    settings.CHAT_DAILY_MESSAGE_LIMIT = 1
    read_sse(post(client, content="یک"))
    res = post(client, content="دو")
    assert res.status_code == 429
    assert "روزانه" in res.data["detail"]


def test_one_stream_at_a_time(auth_api, user, fake_gateway):
    fake_gateway([reply_json()])
    cache.add(f"chat-stream-lock:{user.pk}", 1, 60)
    res = post(auth_api(user), content="سلام")
    assert res.status_code == 409


def test_missing_api_key_returns_503(auth_api, user, settings):
    settings.OPENAI_API_KEY = ""
    res = post(auth_api(user), content="سلام")
    assert res.status_code == 503
    assert res.data["code"] == "ai_not_configured"


def test_cannot_post_into_someone_elses_conversation(auth_api, user, make_user, fake_gateway):
    fake_gateway([reply_json()])
    other = Conversation.objects.create(user=make_user(email="o@example.com"), title="خصوصی")
    res = post(auth_api(user), content="سلام", conversation_id=str(other.pk))
    assert res.status_code == 404


def test_regenerate_replaces_last_answer(auth_api, user, fake_gateway):
    gateway = fake_gateway([reply_json("پاسخ اول"), reply_json("پاسخ دوم")])
    client = auth_api(user)
    meta = read_sse(post(client, content="یه کافه معرفی کن"))[0][1]
    events = read_sse(
        post(
            client,
            conversation_id=meta["conversation_id"],
            regenerate_message_id=meta["assistant_message_id"],
        )
    )
    assert events[-1][0] == "done"
    messages = list(Message.objects.order_by("created_at").values_list("role", "content"))
    assert messages == [("user", "یه کافه معرفی کن"), ("assistant", "پاسخ دوم")]
    assert gateway.calls[1]["input_items"][-1]["content"] == "یه کافه معرفی کن"
    assert Conversation.objects.get().message_count == 2


def test_cancellation_keeps_partial_text(user, make_user, fake_gateway):
    from apps.chat.ai.config import get_ai_config
    from apps.chat.ai.orchestrator import start_turn

    gateway = fake_gateway([reply_json("این یک پاسخ طولانی است که وسطش متوقف می‌شود")], chunk=4)
    conv = Conversation.objects.create(user=user, title="t")
    seen = {"deltas": 0}

    def cancelled():
        return seen["deltas"] >= 3

    turn = start_turn(
        conversation=conv,
        content="سلام",
        config=get_ai_config(),
        gateway=gateway,
        is_cancelled=cancelled,
    )
    names = []
    for event in turn.run():
        names.append(event.event)
        if event.event == "delta":
            seen["deltas"] += 1
    assert names[-1] == "done"
    msg = Message.objects.get(role="assistant")
    assert msg.status == MessageStatus.STOPPED
    assert msg.content and "متوقف" not in msg.content


def test_conversation_summary_after_long_chat(auth_api, user, fake_gateway, settings):
    settings.CHAT_HISTORY_MESSAGES = 2
    gateway = fake_gateway([reply_json(f"پاسخ {i}") for i in range(5)])
    client = auth_api(user)
    conv_id = None
    for i in range(5):
        body = {"content": f"پیام {i}"}
        if conv_id:
            body["conversation_id"] = conv_id
        events = read_sse(post(client, **body))
        conv_id = events[0][1]["conversation_id"]
    conv = Conversation.objects.get(pk=conv_id)
    assert gateway.summaries >= 1
    assert conv.summary == "خلاصه‌ی آزمایشی"
    assert conv.summarized_message_count > 0
    last_input = gateway.calls[-1]["input_items"]
    assert last_input[0]["role"] == "developer"
    assert "خلاصه" in last_input[0]["content"]


def test_refusal_is_returned_as_text(auth_api, user, monkeypatch, settings):
    from apps.chat.ai.gateway import Completed, Usage

    settings.OPENAI_API_KEY = "k"

    class RefusingGateway:
        def stream(self, **kwargs):
            yield Completed("completed", [], "", "نمی‌توانم در این مورد کمک کنم.", Usage())

        def summarize(self, *a):
            return "", Usage()

    monkeypatch.setattr("apps.chat.views.OpenAIGateway", lambda config: RefusingGateway())
    events = read_sse(post(auth_api(user), content="..."))
    assert "".join(d["text"] for e, d in events if e == "delta") == "نمی‌توانم در این مورد کمک کنم."
    assert events[-1][0] == "done"
