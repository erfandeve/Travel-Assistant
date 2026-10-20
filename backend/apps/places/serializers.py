from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from apps.core.ids import parse_object_id
from apps.core.images import validate_and_process_upload

from .hours import DAY_LABELS, DAYS, validate_opening_hours
from .models import (
    Activity,
    Category,
    City,
    MenuItem,
    MenuSection,
    Place,
    PlaceImage,
    PlaceStatus,
    Province,
    Review,
    SavedItem,
    Tag,
)

# --- Shared fields -------------------------------------------------------------


class ObjectIdField(serializers.CharField):
    def to_representation(self, value):
        return None if value is None else str(value)


class ProcessedImageField(serializers.ImageField):
    """Image upload that is verified, resized and re-encoded to WebP before saving."""

    def to_internal_value(self, data):
        if data in (None, ""):
            return None
        return validate_and_process_upload(data)


class TaxonomyRefMixin:
    @staticmethod
    def category_ref(category):
        if category is None:
            return None
        return {
            "id": str(category.pk),
            "name": category.name,
            "slug": category.slug,
            "kind": category.kind,
            "icon": category.icon,
        }

    @staticmethod
    def city_ref(city):
        if city is None:
            return None
        return {"id": str(city.pk), "name": city.name, "slug": city.slug}


# --- Geography & taxonomy ----------------------------------------------------


class ProvinceSerializer(serializers.ModelSerializer):
    id = ObjectIdField(read_only=True)

    class Meta:
        model = Province
        fields = ["id", "name", "slug", "order"]


class CitySerializer(serializers.ModelSerializer):
    id = ObjectIdField(read_only=True)
    province = serializers.SlugRelatedField(slug_field="slug", queryset=Province.objects.all())
    province_name = serializers.CharField(source="province.name", read_only=True)
    place_count = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = City
        fields = [
            "id",
            "name",
            "slug",
            "province",
            "province_name",
            "is_capital",
            "latitude",
            "longitude",
            "place_count",
        ]


class CategorySerializer(serializers.ModelSerializer):
    id = ObjectIdField(read_only=True)
    parent = serializers.SlugRelatedField(
        slug_field="slug", queryset=Category.objects.all(), allow_null=True, required=False
    )

    class Meta:
        model = Category
        fields = [
            "id",
            "name",
            "slug",
            "parent",
            "kind",
            "icon",
            "description",
            "order",
            "is_active",
        ]

    def validate_parent(self, parent):
        instance = self.instance
        if parent and instance and parent.pk in instance.descendant_ids():
            raise serializers.ValidationError("یک دسته نمی‌تواند زیرمجموعه‌ی خودش باشد.")
        return parent


class TagSerializer(serializers.ModelSerializer):
    id = ObjectIdField(read_only=True)

    class Meta:
        model = Tag
        fields = ["id", "name", "slug", "kind"]

    def validate_slug(self, value):
        if (
            self.instance
            and value != self.instance.slug
            and Place.objects.filter(tags__contains=[self.instance.slug]).exists()
        ):
            raise serializers.ValidationError("نامک تگی که در مکان‌ها استفاده شده قابل تغییر نیست.")
        return value


# --- Place children -------------------------------------------------------------


class MenuItemSerializer(serializers.ModelSerializer):
    id = ObjectIdField(read_only=True)
    image = ProcessedImageField(required=False, allow_null=True)
    image_thumb = serializers.ImageField(read_only=True)
    section_label = serializers.CharField(source="get_section_display", read_only=True)

    class Meta:
        model = MenuItem
        fields = [
            "id",
            "name",
            "description",
            "price",
            "image",
            "image_thumb",
            "section",
            "section_label",
            "is_signature",
            "is_available",
            "order",
        ]


class ActivitySerializer(serializers.ModelSerializer):
    id = ObjectIdField(read_only=True)
    image = ProcessedImageField(required=False, allow_null=True)
    image_thumb = serializers.ImageField(read_only=True)

    class Meta:
        model = Activity
        fields = [
            "id",
            "name",
            "description",
            "price",
            "price_unit",
            "duration_minutes",
            "min_age",
            "max_age",
            "image",
            "image_thumb",
            "is_available",
            "order",
        ]

    def validate(self, attrs):
        min_age = attrs.get("min_age", getattr(self.instance, "min_age", None))
        max_age = attrs.get("max_age", getattr(self.instance, "max_age", None))
        if min_age is not None and max_age is not None and min_age > max_age:
            raise serializers.ValidationError({"max_age": "حداکثر سن باید از حداقل سن بیشتر باشد."})
        return attrs


class PlaceImageSerializer(serializers.ModelSerializer):
    id = ObjectIdField(read_only=True)
    image = ProcessedImageField()
    thumb = serializers.ImageField(read_only=True)

    class Meta:
        model = PlaceImage
        fields = ["id", "image", "thumb", "caption", "order"]


# --- Public place serializers ----------------------------------------------------


class PlaceCardSerializer(TaxonomyRefMixin, serializers.ModelSerializer):
    """Compact representation used by lists, cards and AI tool results."""

    id = ObjectIdField(read_only=True)
    category = serializers.SerializerMethodField()
    city = serializers.SerializerMethodField()
    province = serializers.CharField(source="province.name", read_only=True)
    tags = serializers.ListField(child=serializers.CharField(), read_only=True)
    signature_item = serializers.SerializerMethodField()
    is_open_now = serializers.SerializerMethodField()

    class Meta:
        model = Place
        fields = [
            "id",
            "slug",
            "name",
            "short_description",
            "category",
            "city",
            "province",
            "address",
            "latitude",
            "longitude",
            "tags",
            "logo_thumb",
            "cover",
            "cover_thumb",
            "price_level",
            "avg_cost_per_person",
            "admin_score",
            "user_rating_avg",
            "user_rating_count",
            "rank_score",
            "is_featured",
            "is_sample",
            "is_open_now",
            "signature_item",
        ]

    def get_category(self, obj):
        return self.category_ref(obj.category)

    def get_city(self, obj):
        return self.city_ref(obj.city)

    def get_is_open_now(self, obj) -> bool | None:
        return obj.is_open()

    def get_signature_item(self, obj):
        items = getattr(obj, "signature_items", None)
        if items is None:
            items = list(obj.menu_items.filter(is_signature=True, is_available=True)[:1])
        if not items:
            return None
        item = items[0]
        request = self.context.get("request")
        image = item.image_thumb or item.image
        url = image.url if image else None
        if url and request:
            url = request.build_absolute_uri(url)
        return {"id": str(item.pk), "name": item.name, "price": item.price, "image": url}


def grouped_menu(items, context) -> list[dict]:
    sections: dict[str, dict] = {}
    for item in items:
        bucket = sections.setdefault(
            item.section,
            {"section": item.section, "label": MenuSection(item.section).label, "items": []},
        )
        bucket["items"].append(MenuItemSerializer(item, context=context).data)
    order = [s.value for s in MenuSection]
    return sorted(sections.values(), key=lambda s: order.index(s["section"]))


class PlaceDetailSerializer(PlaceCardSerializer):
    gallery = PlaceImageSerializer(source="images", many=True, read_only=True)
    menu = serializers.SerializerMethodField()
    activities = serializers.SerializerMethodField()
    opening_hours_display = serializers.SerializerMethodField()

    class Meta(PlaceCardSerializer.Meta):
        fields = [
            *PlaceCardSerializer.Meta.fields,
            "description",
            "phone",
            "website",
            "instagram",
            "telegram",
            "logo",
            "opening_hours",
            "opening_hours_display",
            "hours_note",
            "menu_url",
            "menu_qr",
            "gallery",
            "menu",
            "activities",
            "updated_at",
        ]

    def get_menu(self, obj):
        return grouped_menu(obj.menu_items.filter(is_available=True), self.context)

    def get_activities(self, obj):
        return ActivitySerializer(
            obj.activities.filter(is_available=True), many=True, context=self.context
        ).data

    def get_opening_hours_display(self, obj):
        hours = obj.opening_hours or {}
        return [
            {
                "day": day,
                "label": DAY_LABELS[day],
                "intervals": hours.get(day),  # None = unknown, [] = closed
            }
            for day in DAYS
        ]


# --- Management (owner / admin) ------------------------------------------------------

ADMIN_ONLY_FIELDS = ("status", "status_reason", "admin_note", "admin_score", "is_featured", "owner")


class PlaceManageSerializer(TaxonomyRefMixin, serializers.ModelSerializer):
    """Create/update a place. Moderation fields are writable only by admins."""

    id = ObjectIdField(read_only=True)
    category = serializers.SlugRelatedField(
        slug_field="slug", queryset=Category.objects.filter(is_active=True)
    )
    city = serializers.SlugRelatedField(slug_field="slug", queryset=City.objects.all())
    province = serializers.SlugRelatedField(slug_field="slug", read_only=True)
    owner = ObjectIdField(source="owner_id", read_only=True, allow_null=True)
    owner_display = serializers.SerializerMethodField()
    category_detail = serializers.SerializerMethodField()
    city_detail = serializers.SerializerMethodField()
    tags = serializers.ListField(
        child=serializers.CharField(max_length=50), required=False, max_length=15
    )
    logo = ProcessedImageField(required=False, allow_null=True)
    cover = ProcessedImageField(required=False, allow_null=True)
    logo_thumb = serializers.ImageField(read_only=True)
    cover_thumb = serializers.ImageField(read_only=True)
    menu_qr = ProcessedImageField(required=False, allow_null=True)
    item_limits = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    saved_count = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()
    gallery_count = serializers.SerializerMethodField()

    class Meta:
        model = Place
        fields = [
            "id",
            "slug",
            "name",
            "owner",
            "owner_display",
            "category",
            "category_detail",
            "tags",
            "short_description",
            "description",
            "province",
            "city",
            "city_detail",
            "address",
            "latitude",
            "longitude",
            "phone",
            "website",
            "instagram",
            "telegram",
            "logo",
            "logo_thumb",
            "cover",
            "cover_thumb",
            "opening_hours",
            "hours_note",
            "menu_url",
            "menu_qr",
            "item_limits",
            "price_level",
            "avg_cost_per_person",
            "admin_score",
            "user_rating_avg",
            "user_rating_count",
            "rank_score",
            "status",
            "status_label",
            "status_reason",
            "admin_note",
            "is_featured",
            "is_sample",
            "ai_recommendation_count",
            "saved_count",
            "review_count",
            "gallery_count",
            "reviewed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "slug",
            "user_rating_avg",
            "user_rating_count",
            "rank_score",
            "is_sample",
            "ai_recommendation_count",
            "reviewed_at",
            "created_at",
            "updated_at",
        ]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        is_admin = bool(request and request.user.is_authenticated and request.user.is_admin_role)
        if not is_admin:
            for name in ADMIN_ONLY_FIELDS:
                if name in self.fields:
                    self.fields[name].read_only = True

    def get_item_limits(self, obj) -> dict:
        return obj.item_limits() if obj.pk else {}

    def get_saved_count(self, obj) -> int:
        return obj.saved_by.count() if obj.pk else 0

    def get_review_count(self, obj) -> int:
        return obj.reviews.filter(is_visible=True).count() if obj.pk else 0

    def get_gallery_count(self, obj) -> int:
        return obj.images.count() if obj.pk else 0

    def get_owner_display(self, obj):
        return str(obj.owner) if obj.owner_id else None

    def get_category_detail(self, obj):
        return self.category_ref(obj.category)

    def get_city_detail(self, obj):
        return self.city_ref(obj.city)

    def validate_tags(self, tags):
        slugs = list(dict.fromkeys(t.strip().lower() for t in tags if t.strip()))
        known = set(Tag.objects.filter(slug__in=slugs).values_list("slug", flat=True))
        unknown = [s for s in slugs if s not in known]
        if unknown:
            raise serializers.ValidationError(f"تگ نامعتبر: {'، '.join(unknown)}")
        return slugs

    def validate_opening_hours(self, value):
        try:
            return validate_opening_hours(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc

    def validate(self, attrs):
        lat = attrs.get("latitude", getattr(self.instance, "latitude", None))
        lng = attrs.get("longitude", getattr(self.instance, "longitude", None))
        if (lat is None) != (lng is None):
            raise serializers.ValidationError(
                {"latitude": "طول و عرض جغرافیایی را با هم وارد کنید."}
            )
        status = attrs.get("status")
        reason = attrs.get("status_reason", getattr(self.instance, "status_reason", ""))
        if status in (PlaceStatus.REJECTED, PlaceStatus.SUSPENDED) and not reason:
            raise serializers.ValidationError({"status_reason": "دلیل رد یا تعلیق را بنویسید."})
        if "city" in attrs:
            attrs["province"] = attrs["city"].province
        return attrs


class StatusChangeSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=300, required=False, allow_blank=True)


class AdminScoreSerializer(serializers.Serializer):
    admin_score = serializers.FloatField(min_value=0, max_value=10)


class FeatureSerializer(serializers.Serializer):
    is_featured = serializers.BooleanField()


# --- Reviews & saved items ------------------------------------------------------------


class ReviewSerializer(serializers.ModelSerializer):
    id = ObjectIdField(read_only=True)
    user_name = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = ["id", "user_name", "rating", "text", "created_at"]
        read_only_fields = ["created_at"]

    def get_user_name(self, obj):
        return obj.user.name or "کاربر"


class SavedItemSerializer(serializers.ModelSerializer):
    id = ObjectIdField(read_only=True)
    place_id = serializers.CharField(write_only=True, required=False)
    place = serializers.SerializerMethodField()

    class Meta:
        model = SavedItem
        fields = [
            "id",
            "kind",
            "place_id",
            "place",
            "title",
            "itinerary",
            "source_message_id",
            "created_at",
        ]
        read_only_fields = ["created_at"]

    def get_place(self, obj):
        if not obj.place_id:
            return None
        return PlaceCardSerializer(obj.place, context=self.context).data

    def validate(self, attrs):
        user = self.context["request"].user
        kind = attrs.get("kind")
        if kind == SavedItem.Kind.PLACE:
            place_oid = parse_object_id(attrs.pop("place_id", None))
            place = Place.objects.approved().filter(pk=place_oid).first() if place_oid else None
            if place is None:
                raise serializers.ValidationError({"place_id": "مکان موردنظر پیدا نشد."})
            if SavedItem.objects.filter(user=user, kind=kind, place=place).exists():
                raise serializers.ValidationError("این مکان قبلاً ذخیره شده است.")
            attrs["place"] = place
            attrs["title"] = attrs.get("title") or place.name
            attrs["itinerary"] = None
        else:
            attrs.pop("place_id", None)
            itinerary = attrs.get("itinerary")
            if not isinstance(itinerary, dict) or not itinerary:
                raise serializers.ValidationError({"itinerary": "برنامه‌ی سفر معتبر نیست."})
            if len(str(itinerary)) > 100_000:
                raise serializers.ValidationError({"itinerary": "برنامه‌ی سفر بیش از حد بزرگ است."})
            attrs["title"] = attrs.get("title") or itinerary.get("title") or "برنامه‌ی سفر"
        return attrs
