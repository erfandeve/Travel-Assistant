import uuid

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Avg, Count, Q
from django.utils.deconstruct import deconstructible
from django.utils.text import slugify
from django_mongodb_backend.fields import ArrayField
from django_mongodb_backend.managers import MongoManager

from apps.core.images import ThumbnailMixin
from apps.core.models import TimeStampedModel

from .hours import is_open_at, validate_opening_hours
from .ranking import RankingWeights, composite_score


@deconstructible
class UploadTo:
    """Random, non-guessable storage paths sharded by a 2-char prefix."""

    def __init__(self, prefix: str):
        self.prefix = prefix

    def __call__(self, instance, filename):
        ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "webp"
        name = uuid.uuid4().hex
        return f"{self.prefix}/{name[:2]}/{name}.{ext}"

    def __eq__(self, other):
        return isinstance(other, UploadTo) and other.prefix == self.prefix


place_logo_path = UploadTo("places/logos")
place_cover_path = UploadTo("places/covers")
place_gallery_path = UploadTo("places/gallery")
menu_item_path = UploadTo("places/menu")
activity_path = UploadTo("places/activities")
thumb_path = UploadTo("thumbs")


def unique_slug(model, value: str, max_length: int = 80, instance_pk=None) -> str:
    base = slugify(value, allow_unicode=True)[: max_length - 7].strip("-") or "item"
    slug, n = base, 2
    qs = model.objects.all()
    if instance_pk:
        qs = qs.exclude(pk=instance_pk)
    while qs.filter(slug=slug).exists():
        slug = f"{base}-{n}"
        n += 1
    return slug


# --- Geography ----------------------------------------------------------------


class Province(models.Model):
    name = models.CharField("نام", max_length=60, unique=True)
    slug = models.SlugField("نامک", max_length=60, unique=True)
    order = models.PositiveSmallIntegerField("ترتیب", default=0)

    class Meta:
        verbose_name = "استان"
        verbose_name_plural = "استان‌ها"
        ordering = ["order", "name"]

    def __str__(self):
        return self.name


class City(models.Model):
    province = models.ForeignKey(
        Province, on_delete=models.PROTECT, related_name="cities", verbose_name="استان"
    )
    name = models.CharField("نام", max_length=60)
    slug = models.SlugField("نامک", max_length=60, unique=True)
    is_capital = models.BooleanField("مرکز استان", default=False)
    latitude = models.FloatField("عرض جغرافیایی", null=True, blank=True)
    longitude = models.FloatField("طول جغرافیایی", null=True, blank=True)

    class Meta:
        verbose_name = "شهر"
        verbose_name_plural = "شهرها"
        ordering = ["-is_capital", "name"]
        constraints = [
            models.UniqueConstraint(fields=["province", "name"], name="city_unique_per_province")
        ]

    def __str__(self):
        return self.name


# --- Taxonomy -----------------------------------------------------------------


class CategoryKind(models.TextChoices):
    FOOD = "food", "غذا و نوشیدنی"
    ENTERTAINMENT = "entertainment", "تفریح و سرگرمی"
    NATURE = "nature", "طبیعت و فضای باز"
    CULTURE = "culture", "فرهنگی و تاریخی"
    SHOPPING = "shopping", "خرید"
    LODGING = "lodging", "اقامت"


class Category(models.Model):
    """Hierarchical category (e.g. رستوران › فست‌فود). ``kind`` drives budget splitting."""

    name = models.CharField("نام", max_length=80)
    slug = models.SlugField("نامک", max_length=80, unique=True)
    parent = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="children",
        verbose_name="دسته‌ی والد",
    )
    kind = models.CharField("نوع", max_length=20, choices=CategoryKind.choices)
    icon = models.CharField("آیکون (lucide)", max_length=40, blank=True)
    description = models.CharField("توضیح", max_length=200, blank=True)
    order = models.PositiveSmallIntegerField("ترتیب", default=0)
    is_active = models.BooleanField("فعال", default=True)

    class Meta:
        verbose_name = "دسته‌بندی"
        verbose_name_plural = "دسته‌بندی‌ها"
        ordering = ["order", "name"]

    def __str__(self):
        return self.name

    def descendant_ids(self) -> list:
        """IDs of this category and every category below it."""
        ids, frontier = [self.pk], [self.pk]
        while frontier:
            children = list(
                Category.objects.filter(parent_id__in=frontier).values_list("pk", flat=True)
            )
            frontier = [c for c in children if c not in ids]
            ids.extend(frontier)
        return ids


class TagKind(models.TextChoices):
    CUISINE = "cuisine", "نوع غذا"
    FEATURE = "feature", "امکانات"
    VIBE = "vibe", "حال‌وهوا"
    PRODUCT = "product", "محصولات و خدمات"


class Tag(models.Model):
    name = models.CharField("نام", max_length=50)
    slug = models.SlugField("نامک", max_length=50, unique=True)
    kind = models.CharField("نوع", max_length=20, choices=TagKind.choices, default=TagKind.CUISINE)

    class Meta:
        verbose_name = "تگ"
        verbose_name_plural = "تگ‌ها"
        ordering = ["kind", "name"]

    def __str__(self):
        return self.name


# --- Places -------------------------------------------------------------------


class PlaceStatus(models.TextChoices):
    PENDING = "pending", "در انتظار تأیید"
    APPROVED = "approved", "تأییدشده"
    REJECTED = "rejected", "ردشده"
    SUSPENDED = "suspended", "تعلیق‌شده"


class PlaceQuerySet(models.QuerySet):
    def approved(self):
        return self.filter(status=PlaceStatus.APPROVED)

    def ranked(self):
        return self.order_by("-rank_score", "-user_rating_count", "name")


class PlaceManager(MongoManager.from_queryset(PlaceQuerySet)):
    pass


class Place(ThumbnailMixin, TimeStampedModel):
    THUMBNAILS = {"cover": ("cover_thumb", "card"), "logo": ("logo_thumb", "logo")}

    # Basics
    name = models.CharField("نام", max_length=120)
    slug = models.SlugField("نامک", max_length=140, unique=True, allow_unicode=True)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="places",
        verbose_name="مالک",
    )
    category = models.ForeignKey(
        Category, on_delete=models.PROTECT, related_name="places", verbose_name="دسته‌بندی"
    )
    tags = ArrayField(
        models.CharField(max_length=50), default=list, blank=True, verbose_name="تگ‌ها"
    )
    short_description = models.CharField("معرفی کوتاه", max_length=200, blank=True)
    description = models.TextField("توضیحات", blank=True)

    # Location
    province = models.ForeignKey(
        Province, on_delete=models.PROTECT, related_name="places", verbose_name="استان"
    )
    city = models.ForeignKey(
        City, on_delete=models.PROTECT, related_name="places", verbose_name="شهر"
    )
    address = models.CharField("آدرس", max_length=300)
    latitude = models.FloatField(
        "عرض جغرافیایی",
        null=True,
        blank=True,
        validators=[MinValueValidator(-90), MaxValueValidator(90)],
    )
    longitude = models.FloatField(
        "طول جغرافیایی",
        null=True,
        blank=True,
        validators=[MinValueValidator(-180), MaxValueValidator(180)],
    )
    # GeoJSON Point mirrored from latitude/longitude; backed by a 2dsphere index.
    location = models.JSONField("موقعیت GeoJSON", null=True, blank=True, editable=False)

    # Contact
    phone = models.CharField("تلفن", max_length=20, blank=True)
    website = models.URLField("وب‌سایت", blank=True)
    instagram = models.CharField("اینستاگرام", max_length=60, blank=True)
    telegram = models.CharField("تلگرام", max_length=60, blank=True)

    # Media
    logo = models.ImageField("لوگو", upload_to=place_logo_path, null=True, blank=True)
    logo_thumb = models.ImageField(upload_to=thumb_path, null=True, blank=True, editable=False)
    cover = models.ImageField("عکس کاور", upload_to=place_cover_path, null=True, blank=True)
    cover_thumb = models.ImageField(upload_to=thumb_path, null=True, blank=True, editable=False)

    # Hours & price
    opening_hours = models.JSONField(
        "ساعت کاری", default=dict, blank=True, validators=[validate_opening_hours]
    )
    hours_note = models.CharField("توضیح ساعت کاری / تعطیلات", max_length=200, blank=True)

    # Full menu outside our site (online menu link and/or a QR code image)
    menu_url = models.URLField("لینک منوی آنلاین", blank=True)
    menu_qr = models.ImageField(
        "تصویر QR کد منو", upload_to=UploadTo("places/menu-qr"), null=True, blank=True
    )
    price_level = models.PositiveSmallIntegerField(
        "سطح قیمت", default=2, validators=[MinValueValidator(1), MaxValueValidator(4)]
    )
    avg_cost_per_person = models.PositiveIntegerField("میانگین هزینه‌ی هر نفر (تومان)", default=0)

    # Scores
    admin_score = models.FloatField(
        "امتیاز ادمین", default=5.0, validators=[MinValueValidator(0), MaxValueValidator(10)]
    )
    user_rating_avg = models.FloatField("میانگین امتیاز کاربران", default=0)
    user_rating_count = models.PositiveIntegerField("تعداد امتیازها", default=0)
    rank_score = models.FloatField("امتیاز ترکیبی", default=0, editable=False, db_index=True)

    # Moderation
    status = models.CharField(
        "وضعیت", max_length=12, choices=PlaceStatus.choices, default=PlaceStatus.PENDING
    )
    status_reason = models.CharField("دلیل رد / تعلیق", max_length=300, blank=True)
    admin_note = models.TextField("یادداشت ادمین برای صاحب کسب‌وکار", blank=True)
    is_featured = models.BooleanField("ویژه", default=False)
    is_sample = models.BooleanField("داده‌ی نمونه", default=False)
    reviewed_at = models.DateTimeField("تاریخ بررسی", null=True, blank=True)

    # Stats
    ai_recommendation_count = models.PositiveIntegerField(
        "تعداد پیشنهاد توسط هوش مصنوعی", default=0
    )

    objects = PlaceManager()

    class Meta:
        verbose_name = "مکان"
        verbose_name_plural = "مکان‌ها"
        ordering = ["-rank_score"]
        indexes = [
            models.Index(fields=["status", "city", "-rank_score"], name="place_status_city_rank"),
            models.Index(
                fields=["status", "category", "-rank_score"], name="place_status_cat_rank"
            ),
            models.Index(fields=["status", "-created_at"], name="place_status_created"),
            models.Index(fields=["tags"], name="place_tags"),
            models.Index(fields=["status", "avg_cost_per_person"], name="place_status_cost"),
        ]

    def __str__(self):
        return self.name

    @property
    def is_approved(self) -> bool:
        return self.status == PlaceStatus.APPROVED

    def is_open(self, when=None) -> bool | None:
        return is_open_at(self.opening_hours, when)

    def item_limits(self) -> dict:
        """Max menu items / activities for this place (None = unlimited)."""
        from django.conf import settings as dj

        shop = self.category.kind == CategoryKind.SHOPPING if self.category_id else False
        return {
            "menu": dj.MENU_ITEMS_LIMIT or None,
            "activities": (dj.SHOP_ITEMS_LIMIT or None) if shop else None,
        }

    def compute_rank_score(self, weights: RankingWeights | None = None) -> float:
        return composite_score(
            admin_score=self.admin_score,
            user_rating_avg=self.user_rating_avg,
            user_rating_count=self.user_rating_count,
            is_featured=self.is_featured,
            weights=weights or RankingWeights.from_settings(),
        )

    def refresh_rating_aggregates(self, save: bool = True) -> None:
        agg = self.reviews.filter(is_visible=True).aggregate(avg=Avg("rating"), count=Count("pk"))
        self.user_rating_avg = round(agg["avg"] or 0, 2)
        self.user_rating_count = agg["count"] or 0
        if save:
            self.save(update_fields=["user_rating_avg", "user_rating_count", "rank_score"])

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = unique_slug(Place, self.name, 140, self.pk)
        if self.latitude is not None and self.longitude is not None:
            self.location = {"type": "Point", "coordinates": [self.longitude, self.latitude]}
        else:
            self.location = None
        if self.city_id and not self.province_id:
            self.province_id = self.city.province_id
        self.rank_score = self.compute_rank_score()
        update_fields = kwargs.get("update_fields")
        if update_fields is not None:
            kwargs["update_fields"] = list({*update_fields, "rank_score", "location", "updated_at"})
        super().save(*args, **kwargs)


class PlaceImage(ThumbnailMixin, models.Model):
    THUMBNAILS = {"image": ("thumb", "card")}

    place = models.ForeignKey(Place, on_delete=models.CASCADE, related_name="images")
    image = models.ImageField("تصویر", upload_to=place_gallery_path)
    thumb = models.ImageField(upload_to=thumb_path, null=True, blank=True, editable=False)
    caption = models.CharField("توضیح", max_length=120, blank=True)
    order = models.PositiveSmallIntegerField("ترتیب", default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "تصویر گالری"
        verbose_name_plural = "تصاویر گالری"
        ordering = ["order", "created_at"]
        indexes = [models.Index(fields=["place", "order"], name="placeimage_place_order")]

    def __str__(self):
        return self.caption or f"تصویر {self.place}"


class MenuSection(models.TextChoices):
    BREAKFAST = "breakfast", "صبحانه"
    STARTER = "starter", "پیش‌غذا"
    MAIN = "main", "غذای اصلی"
    FAST_FOOD = "fast_food", "فست‌فود"
    SIDE = "side", "مخلفات"
    DESSERT = "dessert", "دسر و شیرینی"
    HOT_DRINK = "hot_drink", "نوشیدنی گرم"
    COLD_DRINK = "cold_drink", "نوشیدنی سرد"
    OTHER = "other", "سایر"


class MenuItem(ThumbnailMixin, TimeStampedModel):
    THUMBNAILS = {"image": ("image_thumb", "square")}

    place = models.ForeignKey(Place, on_delete=models.CASCADE, related_name="menu_items")
    name = models.CharField("نام", max_length=120)
    description = models.CharField("توضیح", max_length=300, blank=True)
    price = models.PositiveIntegerField("قیمت (تومان)")
    image = models.ImageField("عکس", upload_to=menu_item_path, null=True, blank=True)
    image_thumb = models.ImageField(upload_to=thumb_path, null=True, blank=True, editable=False)
    section = models.CharField(
        "بخش منو", max_length=20, choices=MenuSection.choices, default=MenuSection.MAIN
    )
    is_signature = models.BooleanField("غذای شاخص", default=False)
    is_available = models.BooleanField("موجود", default=True)
    order = models.PositiveSmallIntegerField("ترتیب", default=0)

    class Meta:
        verbose_name = "آیتم منو"
        verbose_name_plural = "آیتم‌های منو"
        ordering = ["section", "order", "name"]
        indexes = [
            models.Index(fields=["place", "section", "order"], name="menuitem_place_section"),
            models.Index(fields=["place", "is_signature"], name="menuitem_place_signature"),
        ]

    def __str__(self):
        return self.name


class Activity(ThumbnailMixin, TimeStampedModel):
    THUMBNAILS = {"image": ("image_thumb", "card")}

    place = models.ForeignKey(Place, on_delete=models.CASCADE, related_name="activities")
    name = models.CharField("نام", max_length=120)
    description = models.CharField("توضیح", max_length=400, blank=True)
    price = models.PositiveIntegerField("قیمت (تومان)")
    price_unit = models.CharField("واحد قیمت", max_length=40, default="هر نفر", blank=True)
    duration_minutes = models.PositiveIntegerField("مدت زمان (دقیقه)", null=True, blank=True)
    min_age = models.PositiveSmallIntegerField("حداقل سن", null=True, blank=True)
    max_age = models.PositiveSmallIntegerField("حداکثر سن", null=True, blank=True)
    image = models.ImageField("عکس", upload_to=activity_path, null=True, blank=True)
    image_thumb = models.ImageField(upload_to=thumb_path, null=True, blank=True, editable=False)
    is_available = models.BooleanField("فعال", default=True)
    order = models.PositiveSmallIntegerField("ترتیب", default=0)

    class Meta:
        verbose_name = "فعالیت"
        verbose_name_plural = "فعالیت‌ها"
        ordering = ["order", "name"]
        indexes = [models.Index(fields=["place", "order"], name="activity_place_order")]

    def __str__(self):
        return self.name


class Review(TimeStampedModel):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reviews"
    )
    place = models.ForeignKey(Place, on_delete=models.CASCADE, related_name="reviews")
    rating = models.PositiveSmallIntegerField(
        "امتیاز", validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    text = models.TextField("متن", blank=True, max_length=2000)
    is_visible = models.BooleanField("نمایش", default=True)

    class Meta:
        verbose_name = "نظر"
        verbose_name_plural = "نظرات"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "place"], name="review_one_per_user_place")
        ]
        indexes = [models.Index(fields=["place", "-created_at"], name="review_place_created")]

    def __str__(self):
        return f"{self.place} — {self.rating}"


class SavedItem(TimeStampedModel):
    """A user's bookmark: either a place or an itinerary snapshot from a chat answer."""

    class Kind(models.TextChoices):
        PLACE = "place", "مکان"
        ITINERARY = "itinerary", "برنامه‌ی سفر"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saved_items"
    )
    kind = models.CharField(max_length=12, choices=Kind.choices)
    place = models.ForeignKey(
        Place, null=True, blank=True, on_delete=models.CASCADE, related_name="saved_by"
    )
    title = models.CharField("عنوان", max_length=160, blank=True)
    # Itinerary block JSON (frozen at save time) + where it came from.
    itinerary = models.JSONField(null=True, blank=True)
    source_message_id = models.CharField(max_length=24, blank=True)

    class Meta:
        verbose_name = "مورد ذخیره‌شده"
        verbose_name_plural = "موارد ذخیره‌شده"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "kind", "-created_at"], name="saved_user_kind")]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "place"],
                condition=Q(kind="place"),
                name="saved_place_once_per_user",
            )
        ]

    def __str__(self):
        return self.title or str(self.place or self.kind)
