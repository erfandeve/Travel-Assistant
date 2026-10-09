"""Effective AI configuration: environment defaults overridden by admin SiteSettings."""

import json
import logging
from dataclasses import dataclass

from django.conf import settings

from apps.core.models import SiteSettings

logger = logging.getLogger(__name__)

REASONING_EFFORTS = {"none", "minimal", "low", "medium", "high", "xhigh", "max"}


@dataclass(frozen=True)
class AIConfig:
    model: str
    summary_model: str
    reasoning_effort: str | None
    temperature: float | None
    max_output_tokens: int
    max_tokens_per_request: int
    max_tool_rounds: int
    history_messages: int
    daily_message_limit: int
    timeout: float
    max_retries: int

    @property
    def is_configured(self) -> bool:
        return bool(settings.OPENAI_API_KEY)


def _temperature_from_env() -> float | None:
    raw = settings.OPENAI_TEMPERATURE
    try:
        return float(raw) if raw not in ("", None) else None
    except ValueError:
        logger.warning("Ignoring invalid OPENAI_TEMPERATURE")
        return None


def get_ai_config() -> AIConfig:
    s = SiteSettings.get()
    effort = (s.ai_reasoning_effort or settings.OPENAI_REASONING_EFFORT or "").strip().lower()
    return AIConfig(
        model=s.ai_model or settings.OPENAI_MODEL,
        summary_model=s.ai_summary_model or settings.OPENAI_SUMMARY_MODEL,
        reasoning_effort=effort if effort in REASONING_EFFORTS else None,
        temperature=s.ai_temperature if s.ai_temperature is not None else _temperature_from_env(),
        max_output_tokens=s.ai_max_output_tokens or settings.OPENAI_MAX_OUTPUT_TOKENS,
        max_tokens_per_request=settings.OPENAI_MAX_TOKENS_PER_REQUEST,
        max_tool_rounds=s.ai_max_tool_rounds or settings.OPENAI_MAX_TOOL_ROUNDS,
        history_messages=settings.CHAT_HISTORY_MESSAGES,
        daily_message_limit=s.ai_daily_message_limit or settings.CHAT_DAILY_MESSAGE_LIMIT,
        timeout=settings.OPENAI_TIMEOUT_SECONDS,
        max_retries=settings.OPENAI_MAX_RETRIES,
    )


def pricing_table() -> dict[str, list[float]]:
    try:
        table = json.loads(settings.OPENAI_PRICING)
        return {k: [float(x) for x in v] for k, v in table.items()}
    except (ValueError, TypeError, AttributeError):
        logger.warning("Invalid OPENAI_PRICING; cost estimates disabled")
        return {}


def estimate_cost_usd(model: str, input_tokens: int, cached_tokens: int, output_tokens: int):
    prices = pricing_table().get(model)
    if not prices or len(prices) < 3:
        return None
    price_in, price_cached, price_out = prices[:3]
    uncached = max(input_tokens - cached_tokens, 0)
    cost = (uncached * price_in + cached_tokens * price_cached + output_tokens * price_out) / 1e6
    return round(cost, 6)
