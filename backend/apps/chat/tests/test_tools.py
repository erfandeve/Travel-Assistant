import json

import pytest

from apps.chat.ai.schemas import AssistantReply, strict_schema
from apps.chat.ai.tools import ToolContext, run_tool, tool_definitions
from apps.places.models import PlaceStatus

pytestmark = pytest.mark.django_db


def call(name, args, ctx=None):
    ctx = ctx or ToolContext()
    return json.loads(run_tool(name, json.dumps(args), ctx)), ctx


SEARCH_DEFAULTS = {
    "city": None,
    "province": None,
    "categories": None,
    "tags": None,
    "max_avg_cost": None,
    "open_at": None,
    "query": None,
    "limit": None,
}


def test_search_returns_only_approved_ranked_and_records_context(make_place, geo):
    best = make_place(name="بهترین", admin_score=9, tags=["burger"])
    make_place(name="معمولی", admin_score=4, tags=["burger"])
    make_place(name="منتظر", status=PlaceStatus.PENDING, tags=["burger"])
    best.menu_items.create(name="دبل", price=500_000, is_signature=True)
    result, ctx = call("search_places", {**SEARCH_DEFAULTS, "city": "تهران", "tags": ["burger"]})
    assert [p["name"] for p in result["places"]] == ["بهترین", "معمولی"]
    assert result["places"][0]["signature_item"]["name"] == "دبل"
    assert str(best.pk) in ctx.place_ids
    assert ctx.calls[0]["name"] == "search_places"


def test_search_empty_result_tells_model_not_to_invent(make_place):
    result, _ = call("search_places", {**SEARCH_DEFAULTS, "city": "کرمان"})
    assert result["count"] == 0
    assert "هرگز" in result["note"]


def test_search_respects_budget_and_limit(make_place):
    for cost in (100_000, 200_000, 900_000):
        make_place(avg_cost_per_person=cost)
    result, _ = call("search_places", {**SEARCH_DEFAULTS, "max_avg_cost": 250_000, "limit": 1})
    assert result["count"] == 1
    assert result["places"][0]["avg_cost_per_person"] <= 250_000


def test_details_menu_and_activities(make_place):
    place = make_place()
    item = place.menu_items.create(name="پیتزا", price=400_000, section="fast_food")
    place.menu_items.create(name="تمام‌شده", price=1, is_available=False)
    activity = place.activities.create(name="بولینگ", price=280_000)
    details, ctx = call("get_place_details", {"place_id": str(place.pk)})
    assert [m["name"] for m in details["menu"]] == ["پیتزا"]
    assert {str(item.pk), str(activity.pk)} <= ctx.menu_item_ids | ctx.activity_ids

    menu, _ = call("get_menu", {"place_id": str(place.pk), "section": "dessert"})
    assert menu["items"] == []
    acts, _ = call("get_activities", {"place_id": str(place.pk)})
    assert acts["activities"][0]["price"] == 280_000


def test_unapproved_or_invalid_ids_are_not_found(make_place):
    pending = make_place(status=PlaceStatus.SUSPENDED)
    for pid in (str(pending.pk), "nope", "6ac913d9d5b036615882760d"):
        result, _ = call("get_place_details", {"place_id": pid})
        assert result["error"] == "not_found"


def test_list_cities_with_data(make_place, geo):
    make_place(city=geo["gorgan"])
    make_place(city=geo["gorgan"])
    result, _ = call("list_cities_with_data", {})
    assert result["cities"] == [
        {"slug": "gorgan", "name": "گرگان", "province": "گلستان", "place_count": 2}
    ]


def test_bad_arguments_and_unknown_tool_are_reported_not_raised():
    result, _ctx = call("search_places", {"city": "x"})  # missing required (strict) fields
    assert result["error"] == "invalid_arguments"
    result, _ = call("drop_database", {})
    assert result["error"] == "unknown_tool"


def test_tool_definitions_are_strict_with_live_enums(taxonomy):
    defs = {d["name"]: d for d in tool_definitions()}
    assert set(defs) == {
        "search_places",
        "get_place_details",
        "get_menu",
        "get_activities",
        "list_cities_with_data",
    }
    search = defs["search_places"]
    assert search["strict"] is True
    params = search["parameters"]
    assert params["additionalProperties"] is False
    assert set(params["required"]) == set(params["properties"])
    assert "fast-food" in params["properties"]["categories"]["items"]["enum"]


def test_reply_schema_is_strict_compatible():
    schema = json.dumps(strict_schema(AssistantReply))
    assert "oneOf" not in schema and "discriminator" not in schema
    assert next(iter(strict_schema(AssistantReply)["properties"])) == "text"
