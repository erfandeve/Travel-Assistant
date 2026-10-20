"""Tools exposed to the model via function calling.

Every tool reads only approved places from our database and returns compact JSON. Results are
also recorded in a ``ToolContext`` so the server can later verify that every place/menu/activity
the model references was actually returned by a tool.
"""

import json
import logging
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime

from django.core.cache import cache
from django.db.models import Count
from pydantic import BaseModel, ValidationError

from apps.core.ids import parse_object_id
from apps.places.hours import DAY_LABELS, DAYS, TEHRAN, day_key, parse_open_at
from apps.places.models import Activity, Category, City, MenuItem, MenuSection, Place, Tag
from apps.places.search import PlaceFilters, card_queryset, search_places

from .schemas import GetMenuArgs, NoArgs, PlaceIdArgs, SearchPlacesArgs, strict_schema

logger = logging.getLogger(__name__)

DEFAULT_LIMIT = 8
MAX_LIMIT = 20


@dataclass
class ToolContext:
    """Per-turn record of what the model has been shown."""

    place_ids: set[str] = field(default_factory=set)
    menu_item_ids: set[str] = field(default_factory=set)
    activity_ids: set[str] = field(default_factory=set)
    calls: list[dict] = field(default_factory=list)


# --- Serialisation helpers -----------------------------------------------------------------


def _hours_summary(place: Place) -> str:
    hours = place.opening_hours or {}
    if not hours:
        return "نامشخص"
    today = day_key(datetime.now(TEHRAN))
    intervals = hours.get(today)
    if intervals is None:
        return "امروز: نامشخص"
    if not intervals:
        return "امروز تعطیل"
    return "امروز: " + "، ".join(f"{a}-{b}" for a, b in intervals)


def _place_summary(place: Place) -> dict:
    signature = (getattr(place, "signature_items", None) or [None])[0]
    return {
        "place_id": str(place.pk),
        "name": place.name,
        "category": place.category.slug,
        "category_name": place.category.name,
        "category_kind": place.category.kind,
        "city": place.city.name,
        "address": place.address,
        "tags": place.tags,
        "avg_cost_per_person": place.avg_cost_per_person,
        "price_level": place.price_level,
        "rating": round(place.user_rating_avg, 1),
        "rating_count": place.user_rating_count,
        "rank_score": round(place.rank_score, 3),
        "open_now": place.is_open(),
        "hours": _hours_summary(place),
        "signature_item": (
            {"menu_item_id": str(signature.pk), "name": signature.name, "price": signature.price}
            if signature
            else None
        ),
        "short_description": place.short_description,
    }


def _menu_item(item: MenuItem) -> dict:
    return {
        "menu_item_id": str(item.pk),
        "name": item.name,
        "price": item.price,
        "section": item.section,
        "is_signature": item.is_signature,
        "description": item.description,
    }


def _activity(activity: Activity) -> dict:
    return {
        "activity_id": str(activity.pk),
        "name": activity.name,
        "price": activity.price,
        "price_unit": activity.price_unit,
        "duration_minutes": activity.duration_minutes,
        "min_age": activity.min_age,
        "description": activity.description,
    }


def _approved_place(place_id: str) -> Place | None:
    oid = parse_object_id(place_id)
    if not oid:
        return None
    return card_queryset(Place.objects.approved().filter(pk=oid)).first()


# --- Tool implementations ----------------------------------------------------------------------


def search_places_tool(args: SearchPlacesArgs, ctx: ToolContext) -> dict:
    limit = min(max(args.limit or DEFAULT_LIMIT, 1), MAX_LIMIT)
    open_at = parse_open_at(args.open_at) if args.open_at else None
    filters = PlaceFilters(
        city=args.city,
        province=args.province,
        categories=args.categories or [],
        tags=args.tags or [],
        max_avg_cost=args.max_avg_cost,
        open_at=open_at,
        q=args.query,
    )
    places = search_places(filters, limit=limit)
    for place in places:
        ctx.place_ids.add(str(place.pk))
        if place.signature_items:
            ctx.menu_item_ids.add(str(place.signature_items[0].pk))
    result: dict = {"count": len(places), "places": [_place_summary(p) for p in places]}
    if not places:
        result["note"] = (
            "هیچ مکان تأییدشده‌ای با این شرایط پیدا نشد. فیلترها را کمتر کن یا صادقانه بگو "
            "که اطلاعاتی نداریم؛ هرگز مکانی از خودت نساز."
        )
    return result


def get_place_details_tool(args: PlaceIdArgs, ctx: ToolContext) -> dict:
    place = _approved_place(args.place_id)
    if place is None:
        return {"error": "not_found", "message": "این مکان وجود ندارد یا تأیید نشده است."}
    ctx.place_ids.add(str(place.pk))
    menu = list(place.menu_items.filter(is_available=True))
    activities = list(place.activities.filter(is_available=True))
    ctx.menu_item_ids.update(str(i.pk) for i in menu)
    ctx.activity_ids.update(str(a.pk) for a in activities)
    hours = place.opening_hours or {}
    return {
        **_place_summary(place),
        "description": place.description[:600],
        "phone": place.phone,
        "opening_hours": {DAY_LABELS[d]: hours.get(d) for d in DAYS},
        "hours_note": place.hours_note,
        "full_menu_url": place.menu_url or None,
        "menu": [_menu_item(i) for i in menu],
        "activities": [_activity(a) for a in activities],
    }


def get_menu_tool(args: GetMenuArgs, ctx: ToolContext) -> dict:
    place = _approved_place(args.place_id)
    if place is None:
        return {"error": "not_found", "message": "این مکان وجود ندارد یا تأیید نشده است."}
    ctx.place_ids.add(str(place.pk))
    items = place.menu_items.filter(is_available=True)
    if args.section:
        items = items.filter(section=args.section)
    items = list(items)
    ctx.menu_item_ids.update(str(i.pk) for i in items)
    return {"place_id": str(place.pk), "name": place.name, "items": [_menu_item(i) for i in items]}


def get_activities_tool(args: PlaceIdArgs, ctx: ToolContext) -> dict:
    place = _approved_place(args.place_id)
    if place is None:
        return {"error": "not_found", "message": "این مکان وجود ندارد یا تأیید نشده است."}
    ctx.place_ids.add(str(place.pk))
    activities = list(place.activities.filter(is_available=True))
    ctx.activity_ids.update(str(a.pk) for a in activities)
    return {
        "place_id": str(place.pk),
        "name": place.name,
        "activities": [_activity(a) for a in activities],
    }


def list_cities_with_data_tool(args: NoArgs, ctx: ToolContext) -> dict:
    counts = dict(
        Place.objects.approved().values("city").annotate(n=Count("pk")).values_list("city", "n")
    )
    cities = City.objects.filter(pk__in=list(counts)).select_related("province")
    return {
        "cities": sorted(
            (
                {
                    "slug": c.slug,
                    "name": c.name,
                    "province": c.province.name,
                    "place_count": counts[c.pk],
                }
                for c in cities
            ),
            key=lambda c: -c["place_count"],
        )
    }


# --- Registry ---------------------------------------------------------------------------------


@dataclass(frozen=True)
class ToolSpec:
    name: str
    description: str
    args_model: type[BaseModel]
    handler: Callable[[BaseModel, ToolContext], dict]
    status_label: str  # Persian progress text shown in the UI while the tool runs


TOOLS: dict[str, ToolSpec] = {
    spec.name: spec
    for spec in (
        ToolSpec(
            "search_places",
            "جستجوی مکان‌های تأییدشده در دیتابیس. نتایج بر اساس امتیاز ترکیبی مرتب‌اند.",
            SearchPlacesArgs,
            search_places_tool,
            "در حال جستجوی مکان‌ها…",
        ),
        ToolSpec(
            "get_place_details",
            "جزئیات کامل یک مکان شامل منو، فعالیت‌ها و ساعت کاری.",
            PlaceIdArgs,
            get_place_details_tool,
            "در حال بررسی جزئیات مکان…",
        ),
        ToolSpec(
            "get_menu",
            "آیتم‌های منوی یک مکان با قیمت و غذای شاخص.",
            GetMenuArgs,
            get_menu_tool,
            "در حال خواندن منو…",
        ),
        ToolSpec(
            "get_activities",
            "فعالیت‌های یک مکان تفریحی با قیمت و مدت زمان.",
            PlaceIdArgs,
            get_activities_tool,
            "در حال بررسی تفریحات…",
        ),
        ToolSpec(
            "list_cities_with_data",
            "شهرهایی که واقعاً برایشان مکان ثبت‌شده داریم.",
            NoArgs,
            list_cities_with_data_tool,
            "در حال بررسی شهرهای موجود…",
        ),
    )
}


def _taxonomy_enums() -> tuple[list[str], list[str], list[str]]:
    key = "ai-taxonomy-enums"
    cached = cache.get(key)
    if cached:
        return cached
    value = (
        list(Category.objects.filter(is_active=True).values_list("slug", flat=True)),
        list(Tag.objects.values_list("slug", flat=True)),
        [s.value for s in MenuSection],
    )
    cache.set(key, value, 300)
    return value


def tool_definitions() -> list[dict]:
    """Responses API function tool definitions (strict mode, with live enums)."""
    categories, tags, sections = _taxonomy_enums()
    definitions = []
    for spec in TOOLS.values():
        schema = strict_schema(spec.args_model)
        props = schema.get("properties", {})
        if spec.name == "search_places":
            if categories:
                props["categories"] = {
                    "type": ["array", "null"],
                    "items": {"type": "string", "enum": categories},
                }
            if tags:
                props["tags"] = {
                    "type": ["array", "null"],
                    "items": {"type": "string", "enum": tags},
                }
        if spec.name == "get_menu":
            props["section"] = {"type": ["string", "null"], "enum": [*sections, None]}
        definitions.append(
            {
                "type": "function",
                "name": spec.name,
                "description": spec.description,
                "parameters": schema,
                "strict": True,
            }
        )
    return definitions


def run_tool(name: str, raw_arguments: str, ctx: ToolContext) -> str:
    """Execute a tool call and return the JSON string sent back to the model."""
    spec = TOOLS.get(name)
    if spec is None:
        result: dict = {"error": "unknown_tool", "message": f"ابزار {name} وجود ندارد."}
    else:
        try:
            args = spec.args_model.model_validate_json(raw_arguments or "{}")
            result = spec.handler(args, ctx)
        except ValidationError as exc:
            result = {"error": "invalid_arguments", "message": str(exc)[:500]}
        except Exception:
            logger.exception("Tool %s failed", name)
            result = {"error": "tool_failed", "message": "خطای داخلی در اجرای ابزار."}
    ctx.calls.append(
        {
            "name": name,
            "arguments": _safe_json(raw_arguments),
            "result_count": result.get("count", len(result.get("places", []) or [])),
            "error": result.get("error"),
        }
    )
    return json.dumps(result, ensure_ascii=False, default=str)


def _safe_json(raw: str):
    try:
        return json.loads(raw or "{}")
    except ValueError:
        return raw[:500]
