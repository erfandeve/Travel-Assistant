FA_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")


def fa_digits(value) -> str:
    return str(value).translate(FA_DIGITS)


def fa_number(value: int | float) -> str:
    """1250000 → «۱٬۲۵۰٬۰۰۰» (Persian digits, Arabic thousands separator)."""
    return fa_digits(f"{round(value):,}".replace(",", "٬"))
