"""Extension point for one-time-password (OTP) login.

OTP is *not* enabled yet. To add it later:
  1. Implement ``OTPProvider`` for an SMS/email gateway (e.g. Kavenegar, SMS.ir).
  2. Point ``OTP_PROVIDER`` in settings to it.
  3. Wire ``OTPRequestView``/``OTPVerifyView`` (stubs live in views.py) to call
     ``request_code`` and ``verify_code``; issue JWTs exactly like password login.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass

from django.conf import settings
from django.utils.module_loading import import_string


@dataclass(frozen=True)
class OTPChallenge:
    identifier: str
    expires_in_seconds: int


class OTPProvider(ABC):
    @abstractmethod
    def request_code(self, identifier: str) -> OTPChallenge:
        """Generate, store and deliver a code for ``identifier``."""

    @abstractmethod
    def verify_code(self, identifier: str, code: str) -> bool:
        """Return True if ``code`` is valid for ``identifier`` (single use)."""


class DisabledOTPProvider(OTPProvider):
    def request_code(self, identifier: str) -> OTPChallenge:
        raise NotImplementedError

    def verify_code(self, identifier: str, code: str) -> bool:
        raise NotImplementedError


def get_otp_provider() -> OTPProvider:
    path = getattr(settings, "OTP_PROVIDER", "apps.accounts.otp.DisabledOTPProvider")
    return import_string(path)()


def otp_enabled() -> bool:
    return not isinstance(get_otp_provider(), DisabledOTPProvider)
