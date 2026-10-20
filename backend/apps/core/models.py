from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.db import models


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField("تاریخ ایجاد", auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField("تاریخ بروزرسانی", auto_now=True)

    class Meta:
        abstract = True


class SiteSettings(models.Model):
    """Singleton for settings the admin edits at runtime (ranking weights, AI limits…)."""

    CACHE_KEY = "site-settings"

    singleton_key = models.CharField(max_length=20, unique=True, default="default", editable=False)

    # Ranking: score = w_admin·admin + w_user·user + w_featured·featured (each normalised to 0–1)
    ranking_weight_admin = models.FloatField("ضریب امتیاز ادمین", default=0.6)
    ranking_weight_user = models.FloatField("ضریب امتیاز کاربران", default=0.3)
    ranking_weight_featured = models.FloatField("ضریب ویژه بودن", default=0.1)
    # Bayesian smoothing so one 5★ review doesn't outrank fifty 4.6★ reviews.
    rating_prior_mean = models.FloatField("میانگین پیش‌فرض امتیاز کاربران", default=3.5)
    rating_prior_weight = models.FloatField("وزن میانگین پیش‌فرض", default=5)

    # AI overrides — blank/null means "use the environment variable".
    ai_model = models.CharField("مدل هوش مصنوعی", max_length=80, blank=True)
    ai_summary_model = models.CharField("مدل خلاصه‌سازی", max_length=80, blank=True)
    ai_reasoning_effort = models.CharField("سطح استدلال", max_length=10, blank=True)
    ai_temperature = models.FloatField("temperature", null=True, blank=True)
    ai_max_output_tokens = models.PositiveIntegerField(
        "سقف توکن خروجی هر درخواست", null=True, blank=True
    )
    ai_max_tool_rounds = models.PositiveSmallIntegerField("سقف دور ابزارها", null=True, blank=True)
    ai_daily_message_limit = models.PositiveIntegerField(
        "سقف پیام روزانه‌ی هر کاربر", null=True, blank=True
    )

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "تنظیمات سایت"
        verbose_name_plural = "تنظیمات سایت"

    def __str__(self):
        return "تنظیمات سایت"

    def save(self, *args, **kwargs):
        self.singleton_key = "default"
        # Invalidate first: post_save receivers (rank recomputation) must see the new values.
        cache.delete(self.CACHE_KEY)
        super().save(*args, **kwargs)
        cache.delete(self.CACHE_KEY)

    def clean(self):
        weights = [
            self.ranking_weight_admin,
            self.ranking_weight_user,
            self.ranking_weight_featured,
        ]
        if any(w < 0 for w in weights) or sum(weights) <= 0:
            raise ValidationError("ضرایب رتبه‌بندی باید نامنفی و مجموعشان بزرگ‌تر از صفر باشد.")
        if not 1 <= self.rating_prior_mean <= 5:
            raise ValidationError("میانگین پیش‌فرض امتیاز باید بین ۱ تا ۵ باشد.")

    @classmethod
    def get(cls) -> "SiteSettings":
        cached = cache.get(cls.CACHE_KEY)
        if cached is not None:
            return cached
        obj, _ = cls.objects.get_or_create(singleton_key="default")
        cache.set(cls.CACHE_KEY, obj, 60)
        return obj


class ContactMessage(TimeStampedModel):
    """Messages sent from the public «تماس با ما» page; read by admins in the panel."""

    name = models.CharField("نام", max_length=80)
    contact = models.CharField("ایمیل یا شماره تماس", max_length=120)
    subject = models.CharField("موضوع", max_length=120, blank=True)
    message = models.TextField("پیام", max_length=3000)
    is_read = models.BooleanField("خوانده‌شده", default=False, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "پیام تماس"
        verbose_name_plural = "پیام‌های تماس"

    def __str__(self):
        return f"{self.name}: {self.subject or self.message[:40]}"
