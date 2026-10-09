from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.db import models
from django.utils import timezone

from .managers import UserManager


class Role(models.TextChoices):
    USER = "user", "کاربر عادی"
    BUSINESS_OWNER = "business_owner", "صاحب کسب‌وکار"
    ADMIN = "admin", "مدیر"


def avatar_upload_to(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"
    return f"avatars/{instance.pk}/{timezone.now():%Y%m%d%H%M%S}.{ext}"


class User(AbstractBaseUser, PermissionsMixin):
    """A user identified by email *or* Iranian mobile number (at least one)."""

    email = models.EmailField("ایمیل", unique=True, null=True, blank=True)
    phone = models.CharField("موبایل", max_length=11, unique=True, null=True, blank=True)
    # Optional login name (mainly for staff accounts); public sign-up still needs email/phone.
    username = models.CharField("نام کاربری", max_length=30, unique=True, null=True, blank=True)
    name = models.CharField("نام", max_length=120, blank=True)
    avatar = models.ImageField("آواتار", upload_to=avatar_upload_to, null=True, blank=True)
    role = models.CharField("نقش", max_length=20, choices=Role.choices, default=Role.USER)
    is_active = models.BooleanField("فعال", default=True)
    is_staff = models.BooleanField("دسترسی Django admin", default=False)
    date_joined = models.DateTimeField("تاریخ ایجاد", default=timezone.now)
    # Refresh tokens issued before this moment are rejected (set on password change).
    tokens_valid_after = models.DateTimeField(null=True, blank=True, editable=False)

    objects = UserManager()

    USERNAME_FIELD = "email"
    EMAIL_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []

    class Meta:
        verbose_name = "کاربر"
        verbose_name_plural = "کاربران"
        ordering = ["-date_joined"]
        indexes = [models.Index(fields=["role", "-date_joined"], name="user_role_joined_idx")]

    def __str__(self):
        return self.name or self.email or self.phone or self.username or str(self.pk)

    @property
    def identifier(self) -> str:
        return self.email or self.phone or self.username or ""

    @property
    def is_admin_role(self) -> bool:
        return self.role == Role.ADMIN

    @property
    def is_business_owner(self) -> bool:
        return self.role == Role.BUSINESS_OWNER

    def save(self, *args, **kwargs):
        # Admin role and Django-admin access go together, so the fallback admin works.
        if self.role == Role.ADMIN:
            self.is_staff = True
        if self.email == "":
            self.email = None
        if self.phone == "":
            self.phone = None
        if self.username == "":
            self.username = None
        super().save(*args, **kwargs)


class RevokedToken(models.Model):
    """Refresh-token JTIs that may no longer be used (logout / rotation)."""

    class Reason(models.TextChoices):
        ROTATED = "rotated", "چرخش توکن"
        LOGOUT = "logout", "خروج"

    jti = models.CharField(max_length=64, unique=True)
    reason = models.CharField(max_length=10, choices=Reason.choices, default=Reason.LOGOUT)
    user = models.ForeignKey(User, null=True, blank=True, on_delete=models.CASCADE)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "توکن باطل‌شده"
        verbose_name_plural = "توکن‌های باطل‌شده"
        indexes = [models.Index(fields=["expires_at"], name="revoked_token_exp_idx")]

    def __str__(self):
        return self.jti
