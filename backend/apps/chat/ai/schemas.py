"""Model-facing schemas (strict structured outputs) and server-side validation.

The model only *references* data by ID (place_id, menu_item_ids, activity_ids). Names, photos,
prices and totals shown to users are always hydrated from the database (see hydrate.py).

Property order matters: ``text`` comes first so it can be streamed to the user while the rest
of the JSON (blocks) is still being generated.
"""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


# --- Intent ----------------------------------------------------------------------------


class PreferenceSplit(_Strict):
    food_pct: int = Field(description="درصد بودجه برای غذا (۰ تا ۱۰۰)")
    fun_pct: int = Field(description="درصد بودجه برای تفریح (۰ تا ۱۰۰)")


class Intent(_Strict):
    city: str | None = Field(description="شهر مقصد یا محل زندگی کاربر، اگر گفته شده")
    days: int | None = Field(description="تعداد روزهای سفر")
    budget_toman: int | None = Field(description="کل بودجه به تومان (۱۰ میلیون = 10000000)")
    party_size: int | None = Field(description="تعداد نفرات، اگر گفته شده")
    transport: str | None = Field(description="وسیله‌ی نقلیه، مثلاً ماشین شخصی")
    accommodation: str | None = Field(description="وضعیت اقامت، مثلاً خانه دارد")
    preferences: list[str] = Field(description="ترجیحات کوتاه، مثل «تفریح بیشتر از غذا»")
    split: PreferenceSplit | None = Field(description="تقسیم بودجه بین غذا و تفریح")


# --- Blocks ----------------------------------------------------------------------------


class PlaceListItem(_Strict):
    place_id: str
    reason: str = Field(description="یک جمله‌ی کوتاه: چرا این مکان پیشنهاد شد")
    highlight_menu_item_id: str | None = Field(description="آیتم منوی شاخص برای نمایش")


class PlaceListBlock(_Strict):
    type: Literal["place_list"]
    title: str
    items: list[PlaceListItem]


class PlaceDetailBlock(_Strict):
    type: Literal["place_detail"]
    place_id: str


class MenuBlock(_Strict):
    type: Literal["menu"]
    place_id: str
    section: str | None


ItineraryKind = Literal[
    "breakfast",
    "lunch",
    "dinner",
    "cafe",
    "activity",
    "pool",
    "sightseeing",
    "shopping",
    "rest",
    "travel",
    "other",
]


class ItineraryItem(_Strict):
    time: str = Field(description="ساعت شروع HH:MM")
    end_time: str | None = Field(description="ساعت پایان HH:MM")
    kind: ItineraryKind
    title: str = Field(description="عنوان کوتاه برنامه")
    place_id: str | None = Field(description="فقط از نتایج ابزارها؛ برای استراحت null")
    menu_item_ids: list[str] = Field(description="غذاهای پیشنهادی برای هر نفر (از get_menu)")
    activity_ids: list[str] = Field(description="فعالیت‌های پیشنهادی (از get_activities)")
    note: str = Field(description="توضیح یا نکته‌ی کوتاه")


class ItineraryDay(_Strict):
    day_number: int
    title: str
    items: list[ItineraryItem]


class ItineraryBlock(_Strict):
    type: Literal["itinerary"]
    title: str
    city: str
    days: list[ItineraryDay]


class NoticeBlock(_Strict):
    type: Literal["notice"]
    level: Literal["info", "warning"]
    message: str


Block = Annotated[
    PlaceListBlock | PlaceDetailBlock | MenuBlock | ItineraryBlock | NoticeBlock,
    Field(discriminator="type"),
]


class AssistantReply(_Strict):
    text: str = Field(description="پاسخ فارسی، صمیمی و کوتاه برای کاربر (بدون جمع بودجه)")
    blocks: list[Block]
    suggestions: list[str] = Field(description="۲ تا ۴ سؤال پیشنهادی کوتاه برای ادامه‌ی گفتگو")
    intent: Intent


# --- Tool arguments ------------------------------------------------------------------------


class SearchPlacesArgs(_Strict):
    city: str | None = Field(description="نامک یا نام فارسی شهر، مثل gorgan یا گرگان")
    province: str | None
    categories: list[str] | None = Field(description="نامک دسته‌ها از فهرست مجاز")
    tags: list[str] | None = Field(description="نامک تگ‌ها از فهرست مجاز، مثل burger")
    max_avg_cost: int | None = Field(description="حداکثر میانگین هزینه‌ی هر نفر به تومان")
    open_at: str | None = Field(description="فقط مکان‌های باز در این ساعت HH:MM")
    query: str | None = Field(description="جستجوی متنی آزاد")
    limit: int | None = Field(description="حداکثر تعداد نتایج (پیش‌فرض ۸، حداکثر ۲۰)")


class PlaceIdArgs(_Strict):
    place_id: str


class GetMenuArgs(_Strict):
    place_id: str
    section: str | None


class NoArgs(_Strict):
    pass


# --- JSON schema for the API -----------------------------------------------------------------


def _to_any_of(node):
    if isinstance(node, dict):
        node = {k: _to_any_of(v) for k, v in node.items() if k != "discriminator"}
        if "oneOf" in node:
            node["anyOf"] = node.pop("oneOf")
        return node
    if isinstance(node, list):
        return [_to_any_of(v) for v in node]
    return node


def strict_schema(model: type[BaseModel]) -> dict:
    """Strict-mode JSON schema (all fields required, no extra props, anyOf instead of oneOf)."""
    from openai.lib._pydantic import to_strict_json_schema

    return _to_any_of(to_strict_json_schema(model))
