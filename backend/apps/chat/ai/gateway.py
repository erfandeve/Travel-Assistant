"""Thin adapter over the OpenAI Responses API.

Translates SDK stream events into a few normalised events so the orchestrator (and tests) never
depend on SDK internals. All OpenAI calls in the project go through here — server-side only.
The API key is read from settings and never logged or returned to clients.
"""

import logging
from collections.abc import Iterator
from dataclasses import dataclass, field
from typing import Any

import openai
from django.conf import settings

from .config import AIConfig

logger = logging.getLogger(__name__)


# --- Normalised events ------------------------------------------------------------------------


@dataclass
class TextDelta:
    item_id: str
    delta: str
    phase: str | None  # "final_answer" | "commentary" | None


@dataclass
class FunctionCall:
    call_id: str
    name: str
    arguments: str


@dataclass
class Usage:
    input_tokens: int = 0
    cached_tokens: int = 0
    output_tokens: int = 0
    reasoning_tokens: int = 0

    @property
    def total_tokens(self) -> int:
        return self.input_tokens + self.output_tokens

    def add(self, other: "Usage") -> None:
        self.input_tokens += other.input_tokens
        self.cached_tokens += other.cached_tokens
        self.output_tokens += other.output_tokens
        self.reasoning_tokens += other.reasoning_tokens


@dataclass
class Completed:
    status: str  # "completed" | "incomplete"
    output_items: list[dict]
    final_text: str
    refusal: str | None
    usage: Usage
    incomplete_reason: str | None = None
    function_calls: list[FunctionCall] = field(default_factory=list)


class AIError(Exception):
    """An AI failure with a user-facing Persian message."""

    def __init__(self, code: str, message: str, *, retry_after: int | None = None):
        super().__init__(code)
        self.code = code
        self.user_message = message
        self.retry_after = retry_after


AI_ERRORS = {
    "ai_not_configured": "دستیار هوشمند هنوز راه‌اندازی نشده است. لطفاً بعداً دوباره سر بزنید.",
    "ai_unavailable": "سرویس هوش مصنوعی در دسترس نیست. لطفاً چند دقیقه‌ی دیگر دوباره تلاش کنید.",
    "ai_busy": "سرویس هوش مصنوعی الان خیلی شلوغ است. لطفاً کمی بعد دوباره امتحان کنید.",
    "ai_unreachable": "ارتباط با سرویس هوش مصنوعی برقرار نشد. لطفاً دوباره تلاش کنید.",
    "ai_timeout": "پاسخ دستیار بیش از حد طول کشید. لطفاً دوباره تلاش کنید.",
    "ai_error": "دستیار در ساخت پاسخ به مشکل خورد. لطفاً دوباره تلاش کنید.",
    "ai_too_long": "پاسخ از سقف مجاز طولانی‌تر شد. لطفاً درخواست را ساده‌تر یا کوتاه‌تر کنید.",
    "ai_bad_output": "پاسخ دستیار ناقص بود. لطفاً دوباره تلاش کنید.",
}


def ai_error(code: str, **kwargs) -> AIError:
    return AIError(code, AI_ERRORS.get(code, AI_ERRORS["ai_error"]), **kwargs)


def map_openai_error(exc: Exception) -> AIError:
    # Log type/status only — never the request, headers or key.
    status = getattr(exc, "status_code", None)
    code = getattr(exc, "code", None)
    logger.error("OpenAI error: %s status=%s code=%s", type(exc).__name__, status, code)
    if isinstance(exc, openai.APITimeoutError):
        return ai_error("ai_timeout")
    if isinstance(exc, openai.APIConnectionError):
        return ai_error("ai_unreachable")
    if isinstance(exc, openai.RateLimitError):
        if code == "insufficient_quota":
            return ai_error("ai_unavailable")
        return ai_error("ai_busy", retry_after=30)
    if isinstance(exc, openai.AuthenticationError | openai.PermissionDeniedError):
        logger.critical("OpenAI rejected our credentials — check OPENAI_API_KEY.")
        return ai_error("ai_unavailable")
    return ai_error("ai_error")


def _usage_from(response: Any) -> Usage:
    usage = getattr(response, "usage", None)
    if usage is None:
        return Usage()
    in_details = getattr(usage, "input_tokens_details", None)
    out_details = getattr(usage, "output_tokens_details", None)
    return Usage(
        input_tokens=usage.input_tokens or 0,
        cached_tokens=getattr(in_details, "cached_tokens", 0) or 0,
        output_tokens=usage.output_tokens or 0,
        reasoning_tokens=getattr(out_details, "reasoning_tokens", 0) or 0,
    )


def completed_from_response(response: Any) -> Completed:
    final_text, refusal, calls, items = "", None, [], []
    for item in response.output or []:
        items.append(item.model_dump(exclude_none=True) if hasattr(item, "model_dump") else item)
        item_type = getattr(item, "type", None)
        if item_type == "function_call":
            calls.append(FunctionCall(item.call_id, item.name, item.arguments or "{}"))
        elif item_type == "message":
            phase = getattr(item, "phase", None)
            if phase not in (None, "final_answer"):
                continue
            for part in item.content or []:
                if getattr(part, "type", None) == "output_text":
                    final_text += part.text
                elif getattr(part, "type", None) == "refusal":
                    refusal = part.refusal
    details = getattr(response, "incomplete_details", None)
    return Completed(
        status=getattr(response, "status", "completed") or "completed",
        output_items=items,
        final_text=final_text,
        refusal=refusal,
        usage=_usage_from(response),
        incomplete_reason=getattr(details, "reason", None) if details else None,
        function_calls=calls,
    )


class OpenAIGateway:
    def __init__(self, config: AIConfig, client: openai.OpenAI | None = None):
        if not config.is_configured and client is None:
            raise ai_error("ai_not_configured")
        self.config = config
        self.client = client or openai.OpenAI(
            api_key=settings.OPENAI_API_KEY,
            base_url=settings.OPENAI_BASE_URL or None,
            timeout=config.timeout,
            max_retries=config.max_retries,
        )
        self._send_temperature = config.temperature is not None

    def _params(self, *, instructions, input_items, tools, tool_choice, text_format) -> dict:
        params: dict[str, Any] = {
            "model": self.config.model,
            "instructions": instructions,
            "input": input_items,
            "tools": tools,
            "tool_choice": tool_choice,
            "parallel_tool_calls": True,
            "text": {"format": text_format},
            "max_output_tokens": self.config.max_output_tokens,
            # Don't retain conversations on OpenAI's side; carry reasoning state ourselves.
            "store": False,
            "include": ["reasoning.encrypted_content"],
        }
        if self.config.reasoning_effort:
            params["reasoning"] = {"effort": self.config.reasoning_effort}
        if self._send_temperature:
            params["temperature"] = self.config.temperature
        return params

    def stream(self, **kwargs) -> Iterator[TextDelta | Completed]:
        """Stream one model round. Yields TextDelta events, then exactly one Completed."""
        try:
            yield from self._stream(self._params(**kwargs))
        except openai.BadRequestError as exc:
            if self._send_temperature and getattr(exc, "param", None) == "temperature":
                logger.warning(
                    "Model %s rejects temperature; retrying without it", self.config.model
                )
                self._send_temperature = False
                try:
                    yield from self._stream(self._params(**kwargs))
                except openai.OpenAIError as retry_exc:
                    raise map_openai_error(retry_exc) from retry_exc
            else:
                raise map_openai_error(exc) from exc
        except openai.OpenAIError as exc:
            raise map_openai_error(exc) from exc

    def _stream(self, params: dict) -> Iterator[TextDelta | Completed]:
        phases: dict[str, str | None] = {}
        stream = self.client.responses.create(**params, stream=True)
        try:
            for event in stream:
                kind = getattr(event, "type", "")
                if kind == "response.output_item.added":
                    item = event.item
                    if getattr(item, "type", None) == "message":
                        phases[item.id] = getattr(item, "phase", None)
                elif kind == "response.output_text.delta":
                    yield TextDelta(event.item_id, event.delta, phases.get(event.item_id))
                elif kind in ("response.completed", "response.incomplete"):
                    yield completed_from_response(event.response)
                    return
                elif kind == "response.failed":
                    error = getattr(event.response, "error", None)
                    logger.error("OpenAI response failed: %s", getattr(error, "code", None))
                    raise ai_error("ai_error")
                elif kind == "error":
                    logger.error("OpenAI stream error: %s", getattr(event, "code", None))
                    raise ai_error("ai_busy" if "rate" in str(event.code or "") else "ai_error")
        finally:
            close = getattr(stream, "close", None)
            if close:
                close()
        raise ai_error("ai_bad_output")

    def summarize(self, previous_summary: str, transcript: str) -> tuple[str, Usage]:
        """Non-streaming call to the cheaper summary model for conversation memory."""
        prompt = (
            "خلاصه‌ی فشرده و فارسی از این گفتگو بنویس (حداکثر ۱۲ خط). اطلاعات مهم سفر مثل "
            "شهر، بودجه، تعداد نفرات، ترجیحات و نام/شناسه‌ی مکان‌های پیشنهادشده را حفظ کن."
        )
        content = f"خلاصه‌ی قبلی:\n{previous_summary or '—'}\n\nپیام‌های جدید:\n{transcript}"
        try:
            response = self.client.responses.create(
                model=self.config.summary_model,
                instructions=prompt,
                input=[{"role": "user", "content": content}],
                max_output_tokens=800,
                store=False,
            )
        except openai.OpenAIError as exc:
            raise map_openai_error(exc) from exc
        return (response.output_text or "").strip(), _usage_from(response)
