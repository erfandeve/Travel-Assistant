from apps.chat.ai.budget import (
    PricedActivity,
    bucket_for,
    is_per_person,
    item_cost,
    split_from_intent,
    summarize_budget,
)


def test_menu_items_are_multiplied_by_party():
    cost, source = item_cost(
        party_size=3,
        menu_prices=[400_000, 100_000],
        activities=[],
        avg_cost_per_person=900,
        kind="lunch",
    )
    assert (cost, source) == (1_500_000, "menu")


def test_activity_pricing_per_person_vs_group():
    assert is_per_person("هر نفر")
    assert is_per_person("")
    assert is_per_person("هر ساعت")
    assert not is_per_person("هر ساعت هر میز")
    assert not is_per_person("هر ساعت تا ۶ نفر")
    cost, _ = item_cost(
        party_size=4,
        menu_prices=[],
        activities=[PricedActivity(280_000, "هر نفر"), PricedActivity(300_000, "هر ساعت هر میز")],
        avg_cost_per_person=None,
        kind="activity",
    )
    assert cost == 280_000 * 4 + 300_000


def test_fallback_to_average_and_free_rest():
    assert item_cost(
        party_size=2, menu_prices=[], activities=[], avg_cost_per_person=250_000, kind="dinner"
    ) == (500_000, "average")
    assert item_cost(
        party_size=2, menu_prices=[], activities=[], avg_cost_per_person=None, kind="rest"
    ) == (0, "free")
    assert item_cost(
        party_size=2, menu_prices=[], activities=[], avg_cost_per_person=99, kind="rest"
    ) == (0, "free")


def test_buckets():
    assert bucket_for("lunch", None) == "food"
    assert bucket_for("pool", None) == "fun"
    assert bucket_for("other", "food") == "food"
    assert bucket_for("other", "nature") == "fun"
    assert bucket_for("shopping", "shopping") == "other"


def test_split_from_intent():
    assert split_from_intent({"split": {"food_pct": 35, "fun_pct": 65}}) == (35, 65)
    assert split_from_intent({"split": {"food_pct": 1, "fun_pct": 3}}) == (25, 75)
    assert split_from_intent({"preferences": ["تفریح بیشتر از غذا"]}) == (35, 65)
    assert split_from_intent({"preferences": []}) == (50, 50)
    assert split_from_intent({"split": {"food_pct": -5, "fun_pct": 5}}) == (50, 50)
    assert split_from_intent(None) == (50, 50)


def test_summary_targets_remaining_and_over_budget():
    summary = summarize_budget([("food", 3_000_000), ("fun", 5_000_000)], 10_000_000, (35, 65))
    assert summary["total_cost"] == 8_000_000
    assert summary["remaining"] == 2_000_000
    assert summary["over_budget"] is False
    assert summary["targets"] == {"food": 3_500_000, "fun": 6_500_000}
    over = summarize_budget([("fun", 12_000_000)], 10_000_000, (50, 50))
    assert over["over_budget"] is True and over["remaining"] == -2_000_000
    no_budget = summarize_budget([("food", 1)], None, (50, 50))
    assert no_budget["remaining"] is None and no_budget["targets"] is None
