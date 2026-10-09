from datetime import datetime

import pytest
from django.core.exceptions import ValidationError

from apps.places.hours import TEHRAN, is_open_at, parse_open_at, validate_opening_hours

# 2026-10-10 is a Saturday (شنبه).
SAT = datetime(2026, 10, 10, tzinfo=TEHRAN)


def at(day_offset, hour, minute=0):
    return SAT.replace(day=SAT.day + day_offset, hour=hour, minute=minute)


def test_regular_interval():
    hours = {"sat": [["09:00", "17:00"]]}
    assert is_open_at(hours, at(0, 10)) is True
    assert is_open_at(hours, at(0, 17)) is False
    assert is_open_at(hours, at(0, 8, 59)) is False


def test_split_shift():
    hours = {"sat": [["12:00", "16:00"], ["19:00", "23:30"]]}
    assert is_open_at(hours, at(0, 13)) is True
    assert is_open_at(hours, at(0, 17)) is False
    assert is_open_at(hours, at(0, 23, 15)) is True


def test_overnight_spills_into_next_day():
    hours = {"sat": [["18:00", "02:00"]], "sun": []}
    assert is_open_at(hours, at(0, 23)) is True
    assert is_open_at(hours, at(1, 1, 30)) is True  # Sunday 01:30, Sunday itself closed
    assert is_open_at(hours, at(1, 2, 30)) is False


def test_closed_day_and_unknown_day():
    hours = {"sat": []}
    assert is_open_at(hours, at(0, 12)) is False
    assert is_open_at(hours, at(1, 12)) is None  # Sunday not published
    assert is_open_at({}, at(0, 12)) is None


def test_midnight_close():
    hours = {"sat": [["10:00", "24:00"]]}
    assert is_open_at(hours, at(0, 23, 50)) is True


def test_friday_mapping():
    friday = at(6, 10)
    assert friday.weekday() == 4
    assert is_open_at({"fri": [["09:00", "13:00"]]}, friday) is True


@pytest.mark.parametrize(
    "bad",
    [
        {"monday": [["09:00", "10:00"]]},
        {"sat": [["9", "10"]]},
        {"sat": [["09:00", "09:00"]]},
        {"sat": "09:00-10:00"},
        ["sat"],
    ],
)
def test_validation_rejects_bad_input(bad):
    with pytest.raises(ValidationError):
        validate_opening_hours(bad)


def test_parse_open_at():
    assert parse_open_at("21:30").hour == 21
    assert parse_open_at("2026-10-10T08:00").tzinfo is not None
    assert parse_open_at("nonsense") is None
