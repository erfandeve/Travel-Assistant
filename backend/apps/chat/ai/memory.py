"""Conversation memory: recent messages verbatim + a rolling summary of older ones."""

import logging

from django.db.models import F

from apps.chat.models import Conversation, MessageRole, MessageStatus

logger = logging.getLogger(__name__)

SUMMARY_TRIGGER_EXTRA = 6  # summarise once this many messages fall outside the window
MAX_HISTORY_CHARS = 1500


def _block_digest(blocks: list[dict]) -> str:
    """Compact, ID-preserving description of what the user saw, so follow-ups resolve."""
    parts = []
    for block in blocks or []:
        kind = block.get("type")
        if kind == "place_list":
            names = "، ".join(
                f"{i['place']['name']} [{i['place']['id']}]" for i in block.get("items", [])
            )
            parts.append(f"فهرست «{block.get('title', '')}»: {names}")
        elif kind in ("place_detail", "menu"):
            place = block.get("place") or {}
            parts.append(
                f"{'جزئیات' if kind == 'place_detail' else 'منو'} {place.get('name')} [{place.get('id')}]"
            )
        elif kind == "itinerary":
            budget = block.get("budget") or {}
            parts.append(
                f"برنامه‌ی سفر «{block.get('title')}» ({block.get('days_count')} روز، "
                f"جمع {budget.get('total_cost')} تومان از بودجه‌ی {budget.get('total_budget')})"
            )
    return f"\n[نمایش داده‌شده به کاربر: {' | '.join(parts)}]" if parts else ""


def history_items(conversation: Conversation, window: int, exclude_ids=()) -> list[dict]:
    """Responses API input items for previous turns (oldest first)."""
    items: list[dict] = []
    if conversation.summary:
        items.append(
            {
                "role": "developer",
                "content": f"خلاصه‌ی بخش‌های قبلی این گفتگو:\n{conversation.summary}",
            }
        )
    recent = list(
        conversation.messages.exclude(pk__in=list(exclude_ids))
        .filter(status__in=[MessageStatus.COMPLETE, MessageStatus.STOPPED])
        .order_by("-created_at", "-pk")[:window]
    )
    for message in reversed(recent):
        content = message.content[:MAX_HISTORY_CHARS]
        if message.role == MessageRole.ASSISTANT:
            content += _block_digest(message.blocks)
        if content.strip():
            items.append({"role": message.role, "content": content})
    return items


def maybe_update_summary(conversation: Conversation, window: int, gateway) -> dict | None:
    """Summarise messages that fell out of the recent window. Returns usage or None."""
    total = conversation.messages.count()
    outside = total - window
    if outside - conversation.summarized_message_count < SUMMARY_TRIGGER_EXTRA:
        return None
    older = list(
        conversation.messages.order_by("created_at")[
            conversation.summarized_message_count : outside
        ]
    )
    if not older:
        return None
    transcript = "\n".join(
        f"{'کاربر' if m.role == MessageRole.USER else 'دستیار'}: "
        f"{m.content[:800]}{_block_digest(m.blocks) if m.role == MessageRole.ASSISTANT else ''}"
        for m in older
    )
    try:
        summary, usage = gateway.summarize(conversation.summary, transcript)
    except Exception:
        logger.warning("Conversation summary failed", exc_info=True)
        return None
    Conversation.objects.filter(pk=conversation.pk).update(
        summary=summary[:4000], summarized_message_count=F("summarized_message_count") + len(older)
    )
    return usage


def title_from_message(text: str, max_length: int = 48) -> str:
    """Conversation title from the first user message (cut at a word boundary)."""
    clean = " ".join(text.split())
    if len(clean) <= max_length:
        return clean
    cut = clean[:max_length].rsplit(" ", 1)[0]
    return f"{cut}…"
