"""Opening hours.

Stored as JSON keyed by weekday (Iranian week, Saturday first)::

    {"sat": [["09:00", "23:00"]], "fri": [], "thu": [["18:00", "02:00"]], ...}

* an empty list means closed that day;
* a missing day means unknown;
* a closing time earlier than (or equal to) the opening time spills past midnight.
"""

import re
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from django.core.exceptions import ValidationError

TEHRAN = ZoneInfo("Asia/Tehran")
DAYS = ("sat", "sun", "mon", "tue", "wed", "thu", "fri")
DAY_LABELS = {
    "sat": "شنبه",
    "sun": "یکشنبه",
    "mon": "دوشنبه",
    "tue": "سه‌شنبه",
    "wed": "چهارشنبه",
    "thu": "پنجشنبه",
    "fri": "جمعه",
}
# Python: Monday=0 … Sunday=6
_PY_WEEKDAY_TO_DAY = {5: "sat", 6: "sun", 0: "mon", 1: "tue", 2: "wed", 3: "thu", 4: "fri"}
_TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$|^24:00$")


def _parse(value: str) -> time:
    if value == "24:00":
        return time(23, 59, 59)
    hours, minutes = value.split(":")
    return time(int(hours), int(minutes))


def validate_opening_hours(value) -> dict:
    if value in (None, ""):
        return {}
    if not isinstance(value, dict):
        raise ValidationError("ساعت کاری باید به‌صورت روزهای هفته وارد شود.")
    cleaned: dict[str, list[list[str]]] = {}
    for day, intervals in value.items():
        if day not in DAYS:
            raise ValidationError(f"روز نامعتبر: {day}")
        if not isinstance(intervals, list) or len(intervals) > 4:
            raise ValidationError(f"بازه‌های ساعت کاری {DAY_LABELS[day]} معتبر نیست.")
        day_intervals = []
        for interval in intervals:
            if (
                not isinstance(interval, list | tuple)
                or len(interval) != 2
                or not all(isinstance(t, str) and _TIME_RE.match(t) for t in interval)
            ):
                raise ValidationError(f"ساعت {DAY_LABELS[day]} باید به شکل «۰۹:۰۰ تا ۲۳:۰۰» باشد.")
            if interval[0] == interval[1]:
                raise ValidationError(f"ساعت باز و بسته شدن {DAY_LABELS[day]} یکسان است.")
            day_intervals.append([interval[0], interval[1]])
        cleaned[day] = day_intervals
    return cleaned


def day_key(dt: datetime) -> str:
    return _PY_WEEKDAY_TO_DAY[dt.weekday()]


def is_open_at(hours: dict | None, when: datetime | None = None) -> bool | None:
    """True/False if known, None if the place hasn't published hours for that day."""
    if not hours:
        return None
    when = (when or datetime.now(TEHRAN)).astimezone(TEHRAN)
    now_t = when.time()
    today, yesterday = day_key(when), day_key(when - timedelta(days=1))

    for start, end in hours.get(yesterday, []):
        open_t, close_t = _parse(start), _parse(end)
        if close_t <= open_t and now_t < close_t:  # yesterday's interval spilling past midnight
            return True
    if today not in hours:
        return None
    for start, end in hours[today]:
        open_t, close_t = _parse(start), _parse(end)
        if close_t > open_t:
            if open_t <= now_t < close_t:
                return True
        elif now_t >= open_t:  # overnight interval starting today
            return True
    return False


def parse_open_at(value: str | None) -> datetime | None:
    """Accept ISO datetimes or 'HH:MM' (today, Tehran time)."""
    if not value:
        return None
    value = value.strip()
    if _TIME_RE.match(value):
        t = _parse(value)
        return datetime.now(TEHRAN).replace(hour=t.hour, minute=t.minute, second=0, microsecond=0)
    try:
        dt = datetime.fromisoformat(value)
    except ValueError:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=TEHRAN)
