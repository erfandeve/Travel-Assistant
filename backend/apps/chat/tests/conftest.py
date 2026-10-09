import json

import pytest

from apps.chat.ai.gateway import Completed, FunctionCall, TextDelta, Usage
from apps.places.tests.conftest import geo, make_place, taxonomy  # noqa: F401  (fixtures)


def empty_intent(**overrides):
    return {
        "city": None,
        "days": None,
        "budget_toman": None,
        "party_size": None,
        "transport": None,
        "accommodation": None,
        "preferences": [],
        "split": None,
        **overrides,
    }


def reply_json(text="سلام!", blocks=None, suggestions=None, intent=None) -> str:
    return json.dumps(
        {
            "text": text,
            "blocks": blocks or [],
            "suggestions": suggestions if suggestions is not None else ["بیشتر بگو"],
            "intent": intent or empty_intent(),
        },
        ensure_ascii=False,
    )


class FakeGateway:
    """Scripted stand-in for OpenAIGateway. Each round is a list of tool calls or a final JSON."""

    def __init__(self, rounds, chunk=7):
        self.rounds = list(rounds)
        self.calls = []
        self.chunk = chunk
        self.summaries = 0

    def stream(self, **kwargs):
        self.calls.append(kwargs)
        step = self.rounds.pop(0)
        usage = Usage(input_tokens=100, cached_tokens=20, output_tokens=50)
        if isinstance(step, Exception):
            raise step
        if isinstance(step, list):  # tool calls
            calls = [
                FunctionCall(f"call_{i}", name, json.dumps(args))
                for i, (name, args) in enumerate(step)
            ]
            items = [
                {
                    "type": "function_call",
                    "call_id": c.call_id,
                    "name": c.name,
                    "arguments": c.arguments,
                }
                for c in calls
            ]
            yield Completed("completed", items, "", None, usage, function_calls=calls)
            return
        text = step
        for i in range(0, len(text), self.chunk):
            yield TextDelta("msg_1", text[i : i + self.chunk], "final_answer")
        yield Completed("completed", [], text, None, usage)

    def summarize(self, previous, transcript):
        self.summaries += 1
        return "خلاصه‌ی آزمایشی", Usage(input_tokens=10, output_tokens=5)


@pytest.fixture(autouse=True)
def _media_tmp(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path / "media"


@pytest.fixture
def fake_gateway(monkeypatch, settings):
    settings.OPENAI_API_KEY = "test-key-not-real"
    holder = {}

    def install(rounds, chunk=7):
        gateway = FakeGateway(rounds, chunk=chunk)
        holder["gw"] = gateway
        monkeypatch.setattr("apps.chat.views.OpenAIGateway", lambda config: gateway)
        return gateway

    return install


def read_sse(response) -> list[tuple[str, dict]]:
    raw = b"".join(response.streaming_content).decode()
    events = []
    for chunk in raw.split("\n\n"):
        lines = [line for line in chunk.split("\n") if line and not line.startswith(":")]
        if not lines:
            continue
        name = next(line[7:] for line in lines if line.startswith("event: "))
        data = json.loads(next(line[6:] for line in lines if line.startswith("data: ")))
        events.append((name, data))
    return events
