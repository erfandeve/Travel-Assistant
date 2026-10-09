"""Place search shared by the public API and the AI tools.

DB-level filters (status, geography, category tree, tags, cost, text) run in MongoDB; the
opening-hours filter runs in Python on a bounded candidate set because hours are stored as JSON.
"""

from dataclasses import dataclass, field
from datetime import datetime

from django.db import connection
from django.db.models import Prefetch, Q, QuerySet

from .models import Category, City, MenuItem, Place, PlaceStatus, Province, Tag

MAX_TEXT_MATCHES = 500
MAX_OPEN_FILTER_CANDIDATES = 400

_ARABIC_TO_PERSIAN = str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک", "ة": "ه", "‌": " "})


def normalize_fa(value: str) -> str:
    return " ".join((value or "").translate(_ARABIC_TO_PERSIAN).split())


def resolve_city(value: str | None) -> City | None:
    """Find a city by slug or Persian name (tolerant of Arabic ی/ک and ZWNJ)."""
    if not value:
        return None
    value = value.strip()
    city = City.objects.filter(slug=value.lower()).select_related("province").first()
    if city:
        return city
    name = normalize_fa(value)
    for candidate in (name, name.replace(" ", "‌")):
        city = City.objects.filter(name=candidate).select_related("province").first()
        if city:
            return city
    return City.objects.filter(name__icontains=name).select_related("province").first()


def resolve_province(value: str | None) -> Province | None:
    if not value:
        return None
    value = value.strip()
    return (
        Province.objects.filter(slug=value.lower()).first()
        or Province.objects.filter(name=normalize_fa(value)).first()
        or Province.objects.filter(name__icontains=normalize_fa(value)).first()
    )


def resolve_category_ids(values: list[str] | None) -> list:
    """Category slugs (or names) → ids including all descendants."""
    if not values:
        return []
    ids: list = []
    for value in values:
        category = (
            Category.objects.filter(slug=value.strip().lower()).first()
            or Category.objects.filter(name=normalize_fa(value)).first()
        )
        if category:
            ids.extend(i for i in category.descendant_ids() if i not in ids)
    return ids


def resolve_tag_slugs(values: list[str] | None) -> list[str]:
    """Accept tag slugs or Persian names (e.g. "برگر" → "burger")."""
    if not values:
        return []
    slugs: list[str] = []
    for value in values:
        value = value.strip()
        tag = (
            Tag.objects.filter(slug=value.lower()).first()
            or Tag.objects.filter(name=normalize_fa(value)).first()
        )
        slug = tag.slug if tag else value.lower()
        if slug not in slugs:
            slugs.append(slug)
    return slugs


def text_match_ids(query: str) -> list:
    """IDs of places matching a free-text query via the Mongo text index, best first."""
    collection = connection.get_collection(Place._meta.db_table)
    cursor = (
        collection.find(
            {"$text": {"$search": normalize_fa(query)}},
            {"_id": 1, "score": {"$meta": "textScore"}},
        )
        .sort([("score", {"$meta": "textScore"})])
        .limit(MAX_TEXT_MATCHES)
    )
    return [doc["_id"] for doc in cursor]


@dataclass
class PlaceFilters:
    city: str | None = None
    province: str | None = None
    categories: list[str] = field(default_factory=list)
    tags: list[str] = field(default_factory=list)
    max_avg_cost: int | None = None
    min_avg_cost: int | None = None
    price_levels: list[int] = field(default_factory=list)
    open_at: datetime | None = None
    q: str | None = None
    featured: bool | None = None
    statuses: tuple[str, ...] = (PlaceStatus.APPROVED,)
    ordering: str = "rank"


ORDERINGS = {
    "rank": ["-rank_score", "-user_rating_count", "name"],
    "rating": ["-user_rating_avg", "-user_rating_count"],
    "cost": ["avg_cost_per_person", "-rank_score"],
    "-cost": ["-avg_cost_per_person", "-rank_score"],
    "newest": ["-created_at"],
}


def card_queryset(qs: QuerySet | None = None) -> QuerySet:
    """Queryset with everything a place card needs, without N+1 queries."""
    qs = qs if qs is not None else Place.objects.all()
    return qs.select_related("category", "city", "province").prefetch_related(
        Prefetch(
            "menu_items",
            queryset=MenuItem.objects.filter(is_signature=True, is_available=True).order_by(
                "order"
            ),
            to_attr="signature_items",
        )
    )


def filter_places(filters: PlaceFilters) -> QuerySet:
    qs = Place.objects.filter(status__in=list(filters.statuses))

    if filters.city:
        city = resolve_city(filters.city)
        if city is None:
            return qs.none()
        qs = qs.filter(city=city)
    if filters.province:
        province = resolve_province(filters.province)
        if province is None:
            return qs.none()
        qs = qs.filter(province=province)
    if filters.categories:
        category_ids = resolve_category_ids(filters.categories)
        if not category_ids:
            return qs.none()
        qs = qs.filter(category_id__in=category_ids)
    if filters.tags:
        qs = qs.filter(tags__overlap=resolve_tag_slugs(filters.tags))
    if filters.max_avg_cost is not None:
        qs = qs.filter(avg_cost_per_person__lte=filters.max_avg_cost)
    if filters.min_avg_cost is not None:
        qs = qs.filter(avg_cost_per_person__gte=filters.min_avg_cost)
    if filters.price_levels:
        qs = qs.filter(price_level__in=filters.price_levels)
    if filters.featured is not None:
        qs = qs.filter(is_featured=filters.featured)
    if filters.q:
        q = normalize_fa(filters.q)
        tag_slugs = list(Tag.objects.filter(name__icontains=q).values_list("slug", flat=True))
        condition = Q(pk__in=text_match_ids(q)) | Q(name__icontains=q)
        if tag_slugs:
            condition |= Q(tags__overlap=tag_slugs)
        qs = qs.filter(condition)

    return qs.order_by(*ORDERINGS.get(filters.ordering, ORDERINGS["rank"]))


def search_places(filters: PlaceFilters, limit: int | None = None) -> list[Place]:
    """Evaluate a search, applying the opening-hours filter if requested."""
    qs = card_queryset(filter_places(filters))
    if filters.open_at is None:
        return list(qs[:limit] if limit else qs)
    results = []
    for place in qs[:MAX_OPEN_FILTER_CANDIDATES]:
        # Unknown hours (None) are kept out: we only promise places known to be open.
        if place.is_open(filters.open_at) is True:
            results.append(place)
            if limit and len(results) >= limit:
                break
    return results
