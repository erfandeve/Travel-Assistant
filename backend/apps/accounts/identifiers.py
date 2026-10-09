"""Normalisation of login identifiers (email or Iranian mobile number)."""

import re

from django.core.exceptions import ValidationError
from django.core.validators import validate_email

_DIGIT_MAP = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_MOBILE_RE = re.compile(r"^09\d{9}$")


def to_ascii_digits(value: str) -> str:
    return value.translate(_DIGIT_MAP)


def normalize_phone(value: str) -> str:
    """Return a mobile number in ``09xxxxxxxxx`` form or raise ValidationError."""
    digits = re.sub(r"[\s\-()]", "", to_ascii_digits(value or ""))
    if digits.startswith("+98"):
        digits = "0" + digits[3:]
    elif digits.startswith("0098"):
        digits = "0" + digits[4:]
    elif digits.startswith("98") and len(digits) == 12:
        digits = "0" + digits[2:]
    elif digits.startswith("9") and len(digits) == 10:
        digits = "0" + digits
    if not _MOBILE_RE.match(digits):
        raise ValidationError(
            "شماره موبایل معتبر نیست. نمونه‌ی درست: ۰۹۱۲۱۲۳۴۵۶۷", code="invalid_phone"
        )
    return digits


def normalize_email(value: str) -> str:
    email = (value or "").strip().lower()
    try:
        validate_email(email)
    except ValidationError as exc:
        raise ValidationError("ایمیل معتبر نیست.", code="invalid_email") from exc
    return email


_USERNAME_RE = re.compile(r"^[a-z][a-z0-9_.]{2,29}$")
_PHONE_CHARS_RE = re.compile(r"^[\d+()\s\-۰-۹٠-٩]+$")


def normalize_username(value: str) -> str:
    username = (value or "").strip().lower()
    if not _USERNAME_RE.match(username):
        raise ValidationError(
            "نام کاربری باید با حرف انگلیسی شروع شود و ۳ تا ۳۰ کاراکتر (حرف، عدد، _ یا .) باشد.",
            code="invalid_username",
        )
    return username


def parse_identifier(value: str) -> tuple[str, str]:
    """Return ("email"|"phone", normalised value) for a raw login identifier."""
    raw = (value or "").strip()
    if not raw:
        raise ValidationError("ایمیل، شماره موبایل یا نام کاربری را وارد کنید.", code="required")
    if "@" in raw:
        return "email", normalize_email(raw)
    if _PHONE_CHARS_RE.match(raw):
        return "phone", normalize_phone(raw)
    return "username", normalize_username(raw)
