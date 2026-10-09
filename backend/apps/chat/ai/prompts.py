"""System prompt: the admin-editable part (versioned) + server-generated live context."""

from datetime import datetime
from functools import lru_cache
from pathlib import Path

from django.core.cache import cache
from django.db.models import Count

from apps.core.jalali import format_jalali
from apps.core.text import fa_digits
from apps.places.hours import TEHRAN
from apps.places.models import Category, City, Place, Tag

DEFAULT_PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "system_fa.md"
ACTIVE_PROMPT_CACHE_KEY = "ai-active-system-prompt"


@lru_cache(maxsize=1)
def default_prompt() -> str:
    return DEFAULT_PROMPT_PATH.read_text(encoding="utf-8").strip()


def active_prompt() -> tuple[str, int | None]:
    """(prompt text, version) — falls back to the bundled default when none is active."""
    cached = cache.get(ACTIVE_PROMPT_CACHE_KEY)
    if cached:
        return cached
    from apps.chat.models import SystemPrompt

    prompt = SystemPrompt.objects.filter(is_active=True).order_by("-version").first()
    value = (prompt.content, prompt.version) if prompt else (default_prompt(), None)
    cache.set(ACTIVE_PROMPT_CACHE_KEY, value, 60)
    return value


def _taxonomy_context() -> str:
    key = "ai-taxonomy-context"
    cached = cache.get(key)
    if cached:
        return cached
    categories = "، ".join(
        f"{c.slug} ({c.name})" for c in Category.objects.filter(is_active=True).order_by("order")
    )
    tags = "، ".join(f"{t.slug} ({t.name})" for t in Tag.objects.order_by("kind", "name"))
    counts = dict(
        Place.objects.approved().values("city").annotate(n=Count("pk")).values_list("city", "n")
    )
    cities = "، ".join(
        f"{c.name} ({c.slug})" for c in City.objects.filter(pk__in=list(counts)).order_by("name")
    )
    value = (
        f"دسته‌بندی‌های مجاز: {categories}\n"
        f"تگ‌های مجاز: {tags}\n"
        f"شهرهایی که اطلاعات دارند: {cities or 'هنوز هیچ شهری'}"
    )
    cache.set(key, value, 300)
    return value


def build_instructions(user_name: str = "") -> tuple[str, int | None]:
    prompt, version = active_prompt()
    now = datetime.now(TEHRAN)
    context = (
        "\n\n## اطلاعات زنده (توسط سرور)\n"
        f"تاریخ و ساعت فعلی (تهران): {format_jalali(now.date())}، ساعت {fa_digits(now.strftime('%H:%M'))}\n"
        f"{_taxonomy_context()}"
    )
    if user_name:
        context += f"\nنام کاربر: {user_name}"
    return prompt + context, version
