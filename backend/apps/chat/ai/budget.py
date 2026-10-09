"""Server-side itinerary costing. Prices always come from the database, never from the model."""

from dataclasses import dataclass

FOOD_KINDS = {"breakfast", "lunch", "dinner", "cafe"}
FUN_KINDS = {"activity", "pool", "sightseeing"}

DEFAULT_SPLIT = (50, 50)  # food %, fun %
FUN_HEAVY_SPLIT = (35, 65)
FOOD_HEAVY_SPLIT = (65, 35)


@dataclass(frozen=True)
class PricedActivity:
    price: int
    price_unit: str


def bucket_for(kind: str, category_kind: str | None) -> str:
    """'food' | 'fun' | 'other' — used for the per-category budget breakdown."""
    if kind in FOOD_KINDS:
        return "food"
    if kind in FUN_KINDS:
        return "fun"
    if category_kind == "food":
        return "food"
    if category_kind in ("entertainment", "nature", "culture"):
        return "fun"
    return "other"


GROUP_PRICE_MARKERS = ("میز", "اتاق", "گروه", "تا ")


def is_per_person(price_unit: str) -> bool:
    """Prices are per person unless the unit is clearly per table/room/group ("تا ۶ نفر")."""
    unit = (price_unit or "").strip()
    return not any(marker in unit for marker in GROUP_PRICE_MARKERS)


def item_cost(
    *,
    party_size: int,
    menu_prices: list[int],
    activities: list[PricedActivity],
    avg_cost_per_person: int | None,
    kind: str,
) -> tuple[int, str]:
    """Return (cost in Toman for the whole party, source of the estimate)."""
    party = max(party_size, 1)
    if menu_prices:
        return sum(menu_prices) * party, "menu"
    if activities:
        total = 0
        for activity in activities:
            total += activity.price * (party if is_per_person(activity.price_unit) else 1)
        return total, "activities"
    if avg_cost_per_person is not None and kind not in ("rest", "travel"):
        return avg_cost_per_person * party, "average"
    return 0, "free"


def split_from_intent(intent: dict | None) -> tuple[int, int]:
    """Budget split (food %, fun %), honouring the model's extraction when it's sane."""
    split = (intent or {}).get("split") or {}
    food, fun = split.get("food_pct"), split.get("fun_pct")
    if isinstance(food, int) and isinstance(fun, int) and food >= 0 and fun >= 0 and food + fun > 0:
        total = food + fun
        food_pct = round(food * 100 / total)
        return food_pct, 100 - food_pct
    prefs = " ".join((intent or {}).get("preferences") or [])
    if "تفریح" in prefs and ("بیشتر" in prefs or "ترجیح" in prefs):
        return FUN_HEAVY_SPLIT
    if "غذا" in prefs and "بیشتر" in prefs:
        return FOOD_HEAVY_SPLIT
    return DEFAULT_SPLIT


def summarize_budget(
    costs: list[tuple[str, int]], total_budget: int | None, split: tuple[int, int]
) -> dict:
    """Totals per bucket, targets from the split, remaining and over-budget flag."""
    by_category = {"food": 0, "fun": 0, "other": 0}
    for bucket, cost in costs:
        by_category[bucket] += cost
    total = sum(by_category.values())
    summary = {
        "total_cost": total,
        "by_category": by_category,
        "total_budget": total_budget,
        "remaining": None,
        "over_budget": False,
        "split": {"food_pct": split[0], "fun_pct": split[1]},
        "targets": None,
    }
    if total_budget:
        summary["remaining"] = total_budget - total
        summary["over_budget"] = total > total_budget
        summary["targets"] = {
            "food": round(total_budget * split[0] / 100),
            "fun": round(total_budget * split[1] / 100),
        }
    return summary
