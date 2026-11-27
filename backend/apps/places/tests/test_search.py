from datetime import datetime

import pytest

from apps.places.hours import TEHRAN
from apps.places.models import PlaceStatus
from apps.places.search import PlaceFilters, normalize_fa, resolve_city, search_places

pytestmark = pytest.mark.django_db


def names(results):
    return {p.name for p in results}


def test_only_approved_places(make_place):
    make_place(name="تأییدشده")
    for status in (PlaceStatus.PENDING, PlaceStatus.REJECTED, PlaceStatus.SUSPENDED):
        make_place(name=status, status=status)
    assert names(search_places(PlaceFilters())) == {"تأییدشده"}


def test_city_by_slug_or_persian_name(make_place, geo):
    make_place(name="گرگانی", city=geo["gorgan"])
    make_place(name="تهرانی", city=geo["tehran"])
    assert names(search_places(PlaceFilters(city="gorgan"))) == {"گرگانی"}
    assert names(search_places(PlaceFilters(city="گرگان"))) == {"گرگانی"}
    # Arabic yeh/kaf variants typed on some keyboards
    assert resolve_city("تهران") == geo["tehran"]
    assert normalize_fa("كافي") == "کافی"


def test_unknown_city_returns_nothing(make_place):
    make_place()
    assert search_places(PlaceFilters(city="atlantis")) == []


def test_category_includes_descendants(make_place, taxonomy):
    make_place(name="فست‌فودی", category=taxonomy["fast_food"])
    make_place(name="تفریحی", category=taxonomy["fun"])
    assert names(search_places(PlaceFilters(categories=["restaurant"]))) == {"فست‌فودی"}


def test_tags_by_slug_or_persian_name(make_place):
    make_place(name="برگری", tags=["burger", "family"])
    make_place(name="پیتزایی", tags=["pizza"])
    assert names(search_places(PlaceFilters(tags=["burger"]))) == {"برگری"}
    assert names(search_places(PlaceFilters(tags=["برگر"]))) == {"برگری"}
    assert names(search_places(PlaceFilters(tags=["burger", "pizza"]))) == {"برگری", "پیتزایی"}


def test_budget_filter(make_place):
    make_place(name="ارزان", avg_cost_per_person=200_000)
    make_place(name="گران", avg_cost_per_person=1_500_000)
    assert names(search_places(PlaceFilters(max_avg_cost=500_000))) == {"ارزان"}


def test_free_text_query_matches_name_and_tag_names(make_place):
    make_place(name="دود برگر")
    make_place(name="کافه آرام", tags=["burger"])
    make_place(name="پیتزا ناپل")
    assert names(search_places(PlaceFilters(q="برگر"))) == {"دود برگر", "کافه آرام"}


def test_open_at_filter_excludes_closed_and_unknown(make_place):
    hours = {d: [["12:00", "23:00"]] for d in ("sat", "sun", "mon", "tue", "wed", "thu", "fri")}
    make_place(name="باز", opening_hours=hours)
    make_place(name="بسته", opening_hours={d: [] for d in hours})
    make_place(name="نامشخص", opening_hours={})
    when = datetime(2026, 10, 10, 20, 0, tzinfo=TEHRAN)
    assert names(search_places(PlaceFilters(open_at=when))) == {"باز"}


def test_limit_and_rank_order(make_place):
    for score in (3, 9, 6):
        make_place(name=f"s{score}", admin_score=score)
    assert [p.name for p in search_places(PlaceFilters(), limit=2)] == ["s9", "s6"]


def test_api_filters_and_validation(api, make_place):
    make_place(name="الف", tags=["burger"], avg_cost_per_person=300_000)
    res = api.get("/api/v1/places/", {"tags": "burger", "max_cost": 350000})
    assert res.status_code == 200
    assert [p["name"] for p in res.data["results"]] == ["الف"]
    bad = api.get("/api/v1/places/", {"max_cost": "زیاد"})
    assert bad.status_code == 400
    assert "max_cost" in bad.data["errors"]


def test_detail_includes_menu_activities_and_hides_unapproved(api, make_place):
    place = make_place(name="جزئیات")
    place.menu_items.create(name="برگر ویژه", price=500_000, section="fast_food", is_signature=True)
    place.menu_items.create(name="ناموجود", price=1, is_available=False)
    place.activities.create(name="بولینگ", price=250_000)
    res = api.get(f"/api/v1/places/{place.slug}/")
    assert res.status_code == 200
    items = [i["name"] for section in res.data["menu"] for i in section["items"]]
    assert items == ["برگر ویژه"]
    assert res.data["signature_item"]["name"] == "برگر ویژه"
    assert res.data["activities"][0]["name"] == "بولینگ"

    pending = make_place(name="منتظر", status=PlaceStatus.PENDING)
    assert api.get(f"/api/v1/places/{pending.slug}/").status_code == 404


def test_landing_pages_count_parents_and_skip_samples(make_place, taxonomy, geo):
    from rest_framework.test import APIClient

    make_place(category=taxonomy["fast_food"])
    make_place(category=taxonomy["fast_food"])
    make_place(category=taxonomy["fun"], city=geo["gorgan"])
    make_place(category=taxonomy["fun"], is_sample=True)
    make_place(category=taxonomy["fun"], status=PlaceStatus.PENDING)

    res = APIClient().get("/api/v1/seo/landing-pages/")
    assert res.status_code == 200
    pairs = {(r["city"], r["category"]): (r["count"], r["total"]) for r in res.json()}
    assert pairs == {
        ("tehran", "fast-food"): (2, 2),
        ("tehran", "restaurant"): (2, 2),
        ("gorgan", "entertainment"): (1, 1),
        ("tehran", "entertainment"): (0, 1),  # sample only: linkable, not indexable
    }
