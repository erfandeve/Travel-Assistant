import pytest

from apps.chat.ai.hydrate import hydrate_reply
from apps.chat.ai.schemas import AssistantReply
from apps.chat.ai.tools import ToolContext

from .conftest import empty_intent

pytestmark = pytest.mark.django_db

ALL_DAY = {d: [["10:00", "22:00"]] for d in ("sat", "sun", "mon", "tue", "wed", "thu", "fri")}


def reply(blocks, **intent):
    return AssistantReply.model_validate(
        {"text": "x", "blocks": blocks, "suggestions": [], "intent": empty_intent(**intent)}
    )


def ctx_with(*places):
    ctx = ToolContext()
    ctx.place_ids.update(str(p.pk) for p in places)
    return ctx


def test_place_list_drops_unknown_and_unapproved_places(make_place):
    good = make_place(name="واقعی")
    pending = make_place(name="منتظر", status="pending")
    result = hydrate_reply(
        reply(
            [
                {
                    "type": "place_list",
                    "title": "برگرها",
                    "items": [
                        {
                            "place_id": str(good.pk),
                            "reason": "عالی",
                            "highlight_menu_item_id": None,
                        },
                        {
                            "place_id": str(pending.pk),
                            "reason": "x",
                            "highlight_menu_item_id": None,
                        },
                        {
                            "place_id": "000000000000000000000000",
                            "reason": "ساختگی",
                            "highlight_menu_item_id": None,
                        },
                        {
                            "place_id": "not-an-id",
                            "reason": "ساختگی",
                            "highlight_menu_item_id": None,
                        },
                    ],
                }
            ]
        ),
        ctx_with(good),
        {},
    )
    block = result.blocks[0]
    assert [i["place"]["name"] for i in block["items"]] == ["واقعی"]
    assert block["items"][0]["rank"] == 1
    codes = [i["code"] for i in result.issues]
    assert codes.count("unknown_place") == 3
    assert result.place_ids == [str(good.pk)]


def test_place_not_returned_by_tools_is_flagged_but_kept(make_place):
    place = make_place()
    result = hydrate_reply(
        reply([{"type": "place_detail", "place_id": str(place.pk)}]), ToolContext(), {}
    )
    assert result.blocks[0]["place"]["id"] == str(place.pk)
    assert result.issues == [{"code": "place_not_from_tools", "place_id": str(place.pk)}]


def test_highlight_item_must_belong_to_place(make_place):
    a, b = make_place(), make_place()
    foreign = b.menu_items.create(name="غذای دیگری", price=1)
    result = hydrate_reply(
        reply(
            [
                {
                    "type": "place_list",
                    "title": "t",
                    "items": [
                        {
                            "place_id": str(a.pk),
                            "reason": "r",
                            "highlight_menu_item_id": str(foreign.pk),
                        }
                    ],
                }
            ]
        ),
        ctx_with(a),
        {},
    )
    assert result.blocks[0]["items"][0]["highlight_item"] is None
    assert result.issues[0]["code"] == "menu_item_wrong_place"


def _itinerary(food, fun, pool, extra_items=()):
    return {
        "type": "itinerary",
        "title": "سه روز در گرگان",
        "city": "گرگان",
        "days": [
            {
                "day_number": 1,
                "title": "روز اول",
                "items": [
                    {
                        "time": "20:30",
                        "end_time": None,
                        "kind": "dinner",
                        "title": "شام",
                        "place_id": str(food.pk),
                        "menu_item_ids": [str(i.pk) for i in food.menu_items.all()],
                        "activity_ids": [],
                        "note": "",
                    },
                    {
                        "time": "10:00",
                        "end_time": "12:00",
                        "kind": "activity",
                        "title": "بولینگ",
                        "place_id": str(fun.pk),
                        "menu_item_ids": [],
                        "activity_ids": [str(a.pk) for a in fun.activities.all()],
                        "note": "",
                    },
                    {
                        "time": "16:00",
                        "end_time": None,
                        "kind": "pool",
                        "title": "استخر",
                        "place_id": str(pool.pk),
                        "menu_item_ids": [],
                        "activity_ids": [],
                        "note": "",
                    },
                    {
                        "time": "14:00",
                        "end_time": None,
                        "kind": "rest",
                        "title": "استراحت در خانه",
                        "place_id": None,
                        "menu_item_ids": [],
                        "activity_ids": [],
                        "note": "",
                    },
                    *extra_items,
                ],
            }
        ],
    }


@pytest.fixture
def trip(make_place, geo, taxonomy):
    food = make_place(city=geo["gorgan"], opening_hours=ALL_DAY, avg_cost_per_person=1)
    food.menu_items.create(name="کباب", price=450_000)
    food.menu_items.create(name="دوغ", price=50_000)
    fun = make_place(city=geo["gorgan"], category=taxonomy["fun"], opening_hours=ALL_DAY)
    fun.activities.create(name="بولینگ", price=280_000, price_unit="هر نفر")
    pool = make_place(
        city=geo["gorgan"],
        category=taxonomy["fun"],
        avg_cost_per_person=300_000,
        opening_hours=ALL_DAY,
    )
    return food, fun, pool


def test_itinerary_costs_come_from_database(trip):
    food, fun, pool = trip
    result = hydrate_reply(
        reply(
            [_itinerary(food, fun, pool)],
            budget_toman=10_000_000,
            party_size=2,
            split={"food_pct": 35, "fun_pct": 65},
        ),
        ctx_with(food, fun, pool),
        {},
    )
    block = result.blocks[0]
    items = block["days"][0]["items"]
    assert [i["time"] for i in items] == ["10:00", "14:00", "16:00", "20:30"]  # sorted
    by_title = {i["title"]: i for i in items}
    assert by_title["شام"]["estimated_cost"] == (450_000 + 50_000) * 2
    assert by_title["شام"]["cost_source"] == "menu"
    assert by_title["بولینگ"]["estimated_cost"] == 280_000 * 2
    assert by_title["استخر"]["estimated_cost"] == 600_000
    assert by_title["استراحت در خانه"]["estimated_cost"] == 0
    budget = block["budget"]
    assert budget["by_category"] == {"food": 1_000_000, "fun": 1_160_000, "other": 0}
    assert budget["total_cost"] == 2_160_000
    assert budget["remaining"] == 10_000_000 - 2_160_000
    assert budget["targets"] == {"food": 3_500_000, "fun": 6_500_000}
    assert block["days"][0]["day_total"] == 2_160_000
    assert block["city"]["slug"] == "gorgan"
    assert len(result.blocks) == 1  # no over-budget warning


def test_over_budget_is_flagged_with_persian_notice(trip):
    food, fun, pool = trip
    result = hydrate_reply(
        reply([_itinerary(food, fun, pool)], budget_toman=1_000_000, party_size=2),
        ctx_with(food, fun, pool),
        {},
    )
    assert result.blocks[0]["budget"]["over_budget"] is True
    notice = result.blocks[1]
    assert notice["type"] == "notice" and notice["level"] == "warning"
    assert "۱٬۱۶۰٬۰۰۰" in notice["message"]


def test_invented_items_and_wrong_place_ids_are_removed(trip, make_place):
    food, fun, pool = trip
    other = make_place()
    foreign_item = other.menu_items.create(name="نامربوط", price=9_999_999)
    fake = {
        "time": "12:00",
        "end_time": None,
        "kind": "lunch",
        "title": "ناهار خیالی",
        "place_id": str(food.pk),
        "menu_item_ids": [str(foreign_item.pk), "abc"],
        "activity_ids": [],
        "note": "",
    }
    ghost = {
        **fake,
        "title": "مکان خیالی",
        "place_id": "6ac913d9d5b036615882760d",
        "menu_item_ids": [],
    }
    result = hydrate_reply(
        reply([_itinerary(food, fun, pool, [fake, ghost])], party_size=1),
        ctx_with(food, fun, pool),
        {},
    )
    items = {i["title"]: i for i in result.blocks[0]["days"][0]["items"]}
    assert items["ناهار خیالی"]["menu_items"] == []
    assert items["ناهار خیالی"]["cost_source"] == "average"
    assert items["مکان خیالی"]["place"] is None
    assert items["مکان خیالی"]["warnings"]
    codes = {i["code"] for i in result.issues}
    assert {"invalid_menu_item", "unknown_place"} <= codes


def test_closed_hours_warning(trip):
    food, fun, pool = trip
    late = {
        "time": "23:30",
        "end_time": None,
        "kind": "activity",
        "title": "بولینگ نیمه‌شب",
        "place_id": str(fun.pk),
        "menu_item_ids": [],
        "activity_ids": [],
        "note": "",
    }
    result = hydrate_reply(
        reply([_itinerary(food, fun, pool, [late])]), ctx_with(food, fun, pool), {}
    )
    item = next(i for i in result.blocks[0]["days"][0]["items"] if i["title"] == "بولینگ نیمه‌شب")
    assert item["warnings"]
    assert any(i["code"] == "closed_at_time" for i in result.issues)


def test_menu_block_and_notice(make_place):
    place = make_place()
    place.menu_items.create(name="لاته", price=150_000, section="hot_drink")
    place.menu_items.create(name="کیک", price=180_000, section="dessert")
    result = hydrate_reply(
        reply(
            [
                {"type": "menu", "place_id": str(place.pk), "section": "dessert"},
                {"type": "notice", "level": "info", "message": "هنوز برای کرمان اطلاعاتی نداریم."},
            ]
        ),
        ctx_with(place),
        {},
    )
    assert [s["section"] for s in result.blocks[0]["sections"]] == ["dessert"]
    assert result.blocks[1] == {
        "type": "notice",
        "level": "info",
        "message": "هنوز برای کرمان اطلاعاتی نداریم.",
    }
