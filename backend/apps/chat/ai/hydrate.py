"""Validate the model's structured reply against the database and build UI blocks.

Guarantees for every block sent to the client:
* each place exists and is approved (unknown ones are dropped and logged as issues);
* menu items / activities belong to that place and are available;
* every price and total is read/recomputed from the database;
* itinerary budgets are recomputed server-side and over-budget plans are flagged.
"""

import re
from dataclasses import dataclass, field
from datetime import datetime

from apps.core.ids import parse_object_id
from apps.core.text import fa_number
from apps.places.hours import DAYS, TEHRAN, is_open_at
from apps.places.models import Activity, MenuItem, Place
from apps.places.search import card_queryset, resolve_city
from apps.places.serializers import (
    MenuItemSerializer,
    PlaceCardSerializer,
    PlaceDetailSerializer,
    grouped_menu,
)

from .budget import PricedActivity, bucket_for, item_cost, split_from_intent, summarize_budget
from .schemas import AssistantReply
from .tools import ToolContext

TIME_RE = re.compile(r"^([01]?\d|2[0-3]):([0-5]\d)$")
MAX_PLACE_LIST_ITEMS = 12


@dataclass
class HydrationResult:
    blocks: list[dict]
    issues: list[dict] = field(default_factory=list)
    place_ids: list[str] = field(default_factory=list)


class _Lookup:
    """Batch-loads every referenced place / menu item / activity in three queries."""

    def __init__(self, reply: AssistantReply):
        place_ids, menu_ids, activity_ids = set(), set(), set()
        for block in reply.blocks:
            if block.type == "place_list":
                for item in block.items:
                    place_ids.add(item.place_id)
                    if item.highlight_menu_item_id:
                        menu_ids.add(item.highlight_menu_item_id)
            elif block.type in ("place_detail", "menu"):
                place_ids.add(block.place_id)
            elif block.type == "itinerary":
                for day in block.days:
                    for entry in day.items:
                        if entry.place_id:
                            place_ids.add(entry.place_id)
                        menu_ids.update(entry.menu_item_ids)
                        activity_ids.update(entry.activity_ids)

        def oids(values):
            return [o for o in (parse_object_id(v) for v in values) if o]

        self.places = {
            str(p.pk): p
            for p in card_queryset(Place.objects.approved().filter(pk__in=oids(place_ids)))
        }
        self.menu_items = {
            str(m.pk): m for m in MenuItem.objects.filter(pk__in=oids(menu_ids), is_available=True)
        }
        self.activities = {
            str(a.pk): a
            for a in Activity.objects.filter(pk__in=oids(activity_ids), is_available=True)
        }


def _closed_at_all_known_days(place: Place, hhmm: str) -> bool:
    """True if the place publishes hours and is closed at this time on every known day."""
    hours = place.opening_hours or {}
    if not hours or not TIME_RE.match(hhmm):
        return False
    hour, minute = (int(x) for x in hhmm.split(":"))
    base = datetime(2026, 10, 10, hour, minute, tzinfo=TEHRAN)  # a Saturday
    results = []
    for offset, day in enumerate(DAYS):
        if day in hours:
            results.append(is_open_at(hours, base.replace(day=10 + offset)))
    return bool(results) and not any(results)


def hydrate_reply(reply: AssistantReply, ctx: ToolContext, context: dict) -> HydrationResult:
    lookup = _Lookup(reply)
    result = HydrationResult(blocks=[])
    used: list[str] = []

    def issue(code: str, **details):
        result.issues.append({"code": code, **details})

    def place_ok(place_id: str | None) -> Place | None:
        if not place_id:
            return None
        place = lookup.places.get(place_id)
        if place is None:
            issue("unknown_place", place_id=place_id)
            return None
        if place_id not in ctx.place_ids:
            issue("place_not_from_tools", place_id=place_id)
        if place_id not in used:
            used.append(place_id)
        return place

    for block in reply.blocks:
        if block.type == "notice":
            result.blocks.append({"type": "notice", "level": block.level, "message": block.message})

        elif block.type == "place_list":
            items = []
            for entry in block.items[:MAX_PLACE_LIST_ITEMS]:
                place = place_ok(entry.place_id)
                if place is None:
                    continue
                highlight = lookup.menu_items.get(entry.highlight_menu_item_id or "")
                if highlight is not None and highlight.place_id != place.pk:
                    issue("menu_item_wrong_place", menu_item_id=entry.highlight_menu_item_id)
                    highlight = None
                items.append(
                    {
                        "rank": len(items) + 1,
                        "reason": entry.reason,
                        "place": PlaceCardSerializer(place, context=context).data,
                        "highlight_item": (
                            MenuItemSerializer(highlight, context=context).data
                            if highlight
                            else None
                        ),
                    }
                )
            if items:
                result.blocks.append({"type": "place_list", "title": block.title, "items": items})

        elif block.type == "place_detail":
            place = place_ok(block.place_id)
            if place is not None:
                result.blocks.append(
                    {
                        "type": "place_detail",
                        "place": PlaceDetailSerializer(place, context=context).data,
                    }
                )

        elif block.type == "menu":
            place = place_ok(block.place_id)
            if place is not None:
                items = place.menu_items.filter(is_available=True)
                if block.section:
                    items = items.filter(section=block.section)
                result.blocks.append(
                    {
                        "type": "menu",
                        "place": {"id": str(place.pk), "slug": place.slug, "name": place.name},
                        "sections": grouped_menu(items, context),
                    }
                )

        elif block.type == "itinerary":
            built = _hydrate_itinerary(block, reply, lookup, place_ok, issue, context)
            if built is not None:
                result.blocks.append(built)
                if built["budget"]["over_budget"]:
                    over = -built["budget"]["remaining"]
                    result.blocks.append(
                        {
                            "type": "notice",
                            "level": "warning",
                            "message": (
                                f"جمع هزینه‌های تخمینی این برنامه {fa_number(over)} تومان از بودجه‌ی شما "
                                "بیشتر شد. می‌توانید از من بخواهید گزینه‌های ارزان‌تری بچینم."
                            ),
                        }
                    )

    result.place_ids = used
    return result


def _hydrate_itinerary(block, reply, lookup, place_ok, issue, context) -> dict | None:
    intent = reply.intent.model_dump()
    party = intent.get("party_size") or 1
    party = min(max(int(party), 1), 50)
    split = split_from_intent(intent)
    city = resolve_city(block.city)
    costs: list[tuple[str, int]] = []
    days = []

    for day in sorted(block.days, key=lambda d: d.day_number):
        day_items, day_total = [], 0
        for entry in sorted(day.items, key=lambda e: e.time if TIME_RE.match(e.time) else "99"):
            warnings = []
            place = place_ok(entry.place_id)
            if entry.place_id and place is None:
                warnings.append("مکان پیشنهادی در دیتابیس پیدا نشد و حذف شد.")

            menu_items = []
            for mid in entry.menu_item_ids:
                item = lookup.menu_items.get(mid)
                if item is None or place is None or item.place_id != place.pk:
                    issue("invalid_menu_item", menu_item_id=mid, place_id=entry.place_id)
                    continue
                menu_items.append(item)
            activities = []
            for aid in entry.activity_ids:
                activity = lookup.activities.get(aid)
                if activity is None or place is None or activity.place_id != place.pk:
                    issue("invalid_activity", activity_id=aid, place_id=entry.place_id)
                    continue
                activities.append(activity)

            cost, source = item_cost(
                party_size=party,
                menu_prices=[m.price for m in menu_items],
                activities=[PricedActivity(a.price, a.price_unit) for a in activities],
                avg_cost_per_person=place.avg_cost_per_person if place else None,
                kind=entry.kind,
            )
            bucket = bucket_for(entry.kind, place.category.kind if place else None)
            costs.append((bucket, cost))
            day_total += cost

            if place is not None and _closed_at_all_known_days(place, entry.time):
                warnings.append("طبق ساعت کاری ثبت‌شده، این مکان احتمالاً در این ساعت بسته است.")
                issue("closed_at_time", place_id=str(place.pk), time=entry.time)

            day_items.append(
                {
                    "time": entry.time,
                    "end_time": entry.end_time,
                    "kind": entry.kind,
                    "title": entry.title,
                    "note": entry.note,
                    "place": PlaceCardSerializer(place, context=context).data if place else None,
                    "menu_items": [
                        {"id": str(m.pk), "name": m.name, "price": m.price} for m in menu_items
                    ],
                    "activities": [
                        {
                            "id": str(a.pk),
                            "name": a.name,
                            "price": a.price,
                            "price_unit": a.price_unit,
                            "duration_minutes": a.duration_minutes,
                        }
                        for a in activities
                    ],
                    "estimated_cost": cost,
                    "cost_source": source,
                    "budget_bucket": bucket,
                    "warnings": warnings,
                }
            )
        days.append(
            {
                "day_number": day.day_number,
                "title": day.title,
                "items": day_items,
                "day_total": day_total,
            }
        )

    if not any(d["items"] for d in days):
        issue("empty_itinerary")
        return None

    return {
        "type": "itinerary",
        "title": block.title,
        "city": (
            {"name": city.name, "slug": city.slug} if city else {"name": block.city, "slug": None}
        ),
        "days_count": len(days),
        "party_size": party,
        "days": days,
        "budget": summarize_budget(costs, intent.get("budget_toman"), split),
    }
