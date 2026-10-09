"""Uniform, Persian error responses for the whole API.

Shape: {"detail": "<human message>", "code": "<machine code>", "errors": {field: [..]}}
"""

import logging

from django.core.exceptions import PermissionDenied
from django.db.models import ProtectedError, RestrictedError
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)

PERSIAN_MESSAGES = {
    "not_authenticated": "برای ادامه باید وارد حساب کاربری شوید.",
    "authentication_failed": "احراز هویت ناموفق بود. لطفاً دوباره وارد شوید.",
    "token_not_valid": "نشست شما منقضی شده است. لطفاً دوباره وارد شوید.",
    "permission_denied": "شما اجازه‌ی انجام این کار را ندارید.",
    "not_found": "مورد درخواستی پیدا نشد.",
    "throttled": "تعداد درخواست‌های شما زیاد است. کمی صبر کنید و دوباره تلاش کنید.",
    "method_not_allowed": "این عملیات مجاز نیست.",
    "parse_error": "داده‌ی ارسالی قابل خواندن نیست.",
    "unsupported_media_type": "نوع فایل یا داده‌ی ارسالی پشتیبانی نمی‌شود.",
    "invalid": "اطلاعات واردشده معتبر نیست. لطفاً خطاها را بررسی کنید.",
    "server_error": "خطای غیرمنتظره‌ای رخ داد. لطفاً کمی بعد دوباره تلاش کنید.",
}

# JWT library messages are English; always replace them.
AUTH_CODES = {"token_not_valid", "authentication_failed", "not_authenticated"}


def _code_for(exc) -> str:
    if isinstance(exc, exceptions.ValidationError):
        return "invalid"
    codes = exc.get_codes() if hasattr(exc, "get_codes") else None
    if isinstance(codes, str):
        return codes
    if isinstance(codes, dict) and isinstance(codes.get("code"), str):
        return codes["code"]
    return getattr(exc, "default_code", "error")


def persian_exception_handler(exc, context):
    if isinstance(exc, ProtectedError | RestrictedError):
        exc = exceptions.ValidationError(
            {"detail": "این مورد به داده‌های دیگری (مثلاً مکان‌ها) وابسته است و قابل حذف نیست."}
        )
    elif isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, PermissionDenied):
        exc = exceptions.PermissionDenied()

    response = exception_handler(exc, context)
    if response is None:
        logger.exception("Unhandled API error", exc_info=exc)
        return Response(
            {"detail": PERSIAN_MESSAGES["server_error"], "code": "server_error"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    code = _code_for(exc)
    body: dict = {"code": code}
    if isinstance(exc, exceptions.ValidationError):
        data = response.data
        if isinstance(data, dict):
            non_field = data.pop("non_field_errors", None) or data.pop("detail", None)
            body["errors"] = data
            body["detail"] = (
                str(non_field[0] if isinstance(non_field, list) else non_field)
                if non_field
                else PERSIAN_MESSAGES["invalid"]
            )
        else:
            body["detail"] = str(data[0]) if data else PERSIAN_MESSAGES["invalid"]
    else:
        custom = PERSIAN_MESSAGES.get(code)
        detail = response.data.get("detail") if isinstance(response.data, dict) else None
        # Prefer our curated Persian text for generic DRF/JWT errors; keep explicit
        # messages raised by our own views.
        is_default = detail is None or str(detail) == str(getattr(exc, "default_detail", ""))
        if custom and (is_default or code in AUTH_CODES):
            body["detail"] = custom
        else:
            body["detail"] = str(detail or custom or PERSIAN_MESSAGES["server_error"])
        if isinstance(exc, exceptions.Throttled) and exc.wait:
            body["retry_after"] = int(exc.wait)
    response.data = body
    return response
