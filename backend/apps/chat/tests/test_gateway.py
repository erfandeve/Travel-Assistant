"""Tests for the OpenAI adapter with a fake SDK client (no network)."""

from types import SimpleNamespace as NS

import httpx2 as httpx
import openai
import pytest

from apps.chat.ai.config import AIConfig, estimate_cost_usd
from apps.chat.ai.gateway import AIError, Completed, OpenAIGateway, TextDelta


def config(**overrides):
    base = dict(
        model="gpt-6.1-sol",
        summary_model="gpt-6-luna",
        reasoning_effort="low",
        temperature=None,
        max_output_tokens=1000,
        max_tokens_per_request=10000,
        max_tool_rounds=4,
        history_messages=10,
        daily_message_limit=10,
        timeout=10,
        max_retries=0,
    )
    return AIConfig(**{**base, **overrides})


def usage():
    return NS(
        input_tokens=120,
        output_tokens=30,
        input_tokens_details=NS(cached_tokens=100),
        output_tokens_details=NS(reasoning_tokens=10),
    )


class Item(NS):
    def model_dump(self, exclude_none=True):
        return {k: v for k, v in vars(self).items() if v is not None}


def final_response(text):
    message = Item(
        type="message",
        id="msg_1",
        phase="final_answer",
        content=[NS(type="output_text", text=text)],
    )
    return NS(status="completed", output=[message], usage=usage(), incomplete_details=None)


class FakeResponses:
    def __init__(self, scripts):
        self.scripts = list(scripts)
        self.calls = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        script = self.scripts.pop(0)
        if isinstance(script, Exception):
            raise script
        return iter(script)


def gateway_with(scripts, **cfg):
    responses = FakeResponses(scripts)
    client = NS(responses=responses)
    return OpenAIGateway(config(**cfg), client=client), responses


def stream_kwargs():
    return dict(instructions="sys", input_items=[], tools=[], tool_choice="auto", text_format={})


def test_streams_only_final_answer_text_and_parses_completion():
    events = [
        NS(type="response.output_item.added", item=NS(type="message", id="c1", phase="commentary")),
        NS(type="response.output_text.delta", item_id="c1", delta="در حال فکر"),
        NS(
            type="response.output_item.added",
            item=NS(type="message", id="msg_1", phase="final_answer"),
        ),
        NS(type="response.output_text.delta", item_id="msg_1", delta='{"text":"سل'),
        NS(type="response.completed", response=final_response('{"text":"سلام"}')),
    ]
    gateway, responses = gateway_with([events])
    out = list(gateway.stream(**stream_kwargs()))
    deltas = [e for e in out if isinstance(e, TextDelta)]
    assert [d.phase for d in deltas] == ["commentary", "final_answer"]
    done = out[-1]
    assert isinstance(done, Completed)
    assert done.final_text == '{"text":"سلام"}'
    assert done.usage.cached_tokens == 100 and done.usage.reasoning_tokens == 10

    sent = responses.calls[0]
    assert sent["store"] is False
    assert sent["include"] == ["reasoning.encrypted_content"]
    assert sent["reasoning"] == {"effort": "low"}
    assert "temperature" not in sent
    assert sent["stream"] is True


def test_function_calls_are_collected():
    call = Item(type="function_call", call_id="c_1", name="search_places", arguments="{}", id="fc")
    response = NS(status="completed", output=[call], usage=usage(), incomplete_details=None)
    gateway, _ = gateway_with([[NS(type="response.completed", response=response)]])
    done = list(gateway.stream(**stream_kwargs()))[-1]
    assert done.function_calls[0].name == "search_places"
    assert done.output_items[0]["call_id"] == "c_1"


def _request():
    return httpx.Request("POST", "https://api.openai.com/v1/responses")


def _status_error(cls, status, code=None, param=None):
    response = httpx.Response(status, request=_request())
    return cls("x", response=response, body={"code": code, "param": param, "message": "x"})


@pytest.mark.parametrize(
    ("exc", "code"),
    [
        (openai.APIConnectionError(request=_request()), "ai_unreachable"),
        (openai.APITimeoutError(request=_request()), "ai_timeout"),
        (_status_error(openai.RateLimitError, 429), "ai_busy"),
        (_status_error(openai.RateLimitError, 429, code="insufficient_quota"), "ai_unavailable"),
        (_status_error(openai.AuthenticationError, 401), "ai_unavailable"),
        (_status_error(openai.InternalServerError, 500), "ai_error"),
    ],
)
def test_errors_map_to_persian_codes(exc, code):
    gateway, _ = gateway_with([exc])
    with pytest.raises(AIError) as info:
        list(gateway.stream(**stream_kwargs()))
    assert info.value.code == code
    assert info.value.user_message  # Persian text for the UI


def test_temperature_is_dropped_when_model_rejects_it():
    events = [NS(type="response.completed", response=final_response("{}"))]
    rejection = _status_error(openai.BadRequestError, 400, param="temperature")
    gateway, responses = gateway_with([rejection, events], temperature=0.4)
    assert isinstance(list(gateway.stream(**stream_kwargs()))[-1], Completed)
    assert responses.calls[0]["temperature"] == 0.4
    assert "temperature" not in responses.calls[1]


def test_incomplete_and_failed_responses():
    incomplete = NS(
        status="incomplete",
        output=[],
        usage=usage(),
        incomplete_details=NS(reason="max_output_tokens"),
    )
    gateway, _ = gateway_with([[NS(type="response.incomplete", response=incomplete)]])
    done = list(gateway.stream(**stream_kwargs()))[-1]
    assert done.status == "incomplete" and done.incomplete_reason == "max_output_tokens"

    failed = NS(type="response.failed", response=NS(error=NS(code="server_error")))
    gateway, _ = gateway_with([[failed]])
    with pytest.raises(AIError):
        list(gateway.stream(**stream_kwargs()))


def test_missing_key_without_client(settings):
    settings.OPENAI_API_KEY = ""
    with pytest.raises(AIError) as info:
        OpenAIGateway(config())
    assert info.value.code == "ai_not_configured"


def test_cost_estimate(settings):
    assert estimate_cost_usd("gpt-6.1-sol", 1_000_000, 0, 0) == 2.0
    assert estimate_cost_usd("gpt-6.1-sol", 1_000_000, 1_000_000, 1_000_000) == pytest.approx(10.1)
    assert estimate_cost_usd("unknown-model", 1, 0, 1) is None
