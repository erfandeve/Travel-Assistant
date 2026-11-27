from datetime import datetime

from django.db.models import Count
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.ids import parse_object_id
from apps.core.permissions import IsAdminOrReadOnly, IsAdminRole, IsBusinessOwner
from apps.core.text import fa_digits

from .hours import TEHRAN, parse_open_at
from .models import (
    Activity,
    Category,
    City,
    MenuItem,
    Place,
    PlaceImage,
    PlaceStatus,
    Province,
    Review,
    SavedItem,
    Tag,
)
from .search import PlaceFilters, card_queryset, filter_places, search_places
from .serializers import (
    ActivitySerializer,
    AdminScoreSerializer,
    CategorySerializer,
    CitySerializer,
    FeatureSerializer,
    MenuItemSerializer,
    PlaceCardSerializer,
    PlaceDetailSerializer,
    PlaceImageSerializer,
    PlaceManageSerializer,
    ProvinceSerializer,
    ReviewSerializer,
    SavedItemSerializer,
    StatusChangeSerializer,
    TagSerializer,
    grouped_menu,
)
from .services import set_place_status

MAX_GALLERY_IMAGES = 20


def _csv(value: str | None) -> list[str]:
    return [v.strip() for v in (value or "").split(",") if v.strip()]


def _int_or_none(value, field: str) -> int | None:
    if value in (None, ""):
        return None
    try:
        return int(value)
    except (TypeError, ValueError) as exc:
        raise ValidationError({field: "باید عدد باشد."}) from exc


def filters_from_request(request, statuses=(PlaceStatus.APPROVED,)) -> PlaceFilters:
    params = request.query_params
    open_at = None
    if params.get("open_now") in ("1", "true"):
        open_at = datetime.now(TEHRAN)
    elif params.get("open_at"):
        open_at = parse_open_at(params["open_at"])
        if open_at is None:
            raise ValidationError({"open_at": "زمان واردشده معتبر نیست (مثلاً ۲۱:۰۰)."})
    featured = params.get("featured")
    return PlaceFilters(
        city=params.get("city"),
        province=params.get("province"),
        categories=_csv(params.get("category")),
        tags=_csv(params.get("tags")),
        max_avg_cost=_int_or_none(params.get("max_cost"), "max_cost"),
        min_avg_cost=_int_or_none(params.get("min_cost"), "min_cost"),
        price_levels=[int(p) for p in _csv(params.get("price_level")) if p.isdigit()],
        open_at=open_at,
        q=params.get("q"),
        featured=None if featured is None else featured in ("1", "true"),
        statuses=statuses,
        ordering=params.get("ordering", "rank"),
    )


PLACE_FILTER_PARAMS = [
    OpenApiParameter("city", str, description="نامک یا نام فارسی شهر"),
    OpenApiParameter("province", str),
    OpenApiParameter("category", str, description="نامک دسته‌ها، جداشده با کاما"),
    OpenApiParameter("tags", str, description="نامک تگ‌ها، جداشده با کاما"),
    OpenApiParameter("max_cost", int),
    OpenApiParameter("min_cost", int),
    OpenApiParameter("price_level", str),
    OpenApiParameter("open_now", bool),
    OpenApiParameter("open_at", str, description="HH:MM یا ISO datetime"),
    OpenApiParameter("featured", bool),
    OpenApiParameter("q", str),
    OpenApiParameter("ordering", str, enum=["rank", "rating", "cost", "-cost", "newest"]),
]


# --- Geography & taxonomy (public read, admin write) ---------------------------------


class ProvinceViewSet(viewsets.ModelViewSet):
    queryset = Province.objects.all()
    serializer_class = ProvinceSerializer
    permission_classes = [IsAdminOrReadOnly]
    lookup_field = "slug"
    pagination_class = None


class CityViewSet(viewsets.ModelViewSet):
    serializer_class = CitySerializer
    permission_classes = [IsAdminOrReadOnly]
    lookup_field = "slug"
    pagination_class = None

    @extend_schema(
        parameters=[
            OpenApiParameter("province", str),
            OpenApiParameter("has_places", bool, description="فقط شهرهایی که مکان تأییدشده دارند"),
        ]
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        qs = City.objects.select_related("province")
        province = self.request.query_params.get("province")
        if province:
            qs = qs.filter(province__slug=province)
        if self.action == "list" and self.request.query_params.get("has_places") in ("1", "true"):
            counts = dict(
                Place.objects.approved()
                .values("city")
                .annotate(n=Count("pk"))
                .values_list("city", "n")
            )
            cities = list(qs.filter(pk__in=list(counts)))
            for city in cities:
                city.place_count = counts.get(city.pk, 0)
            return sorted(cities, key=lambda c: -c.place_count)
        return qs


class CategoryViewSet(viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    permission_classes = [IsAdminOrReadOnly]
    lookup_field = "slug"
    pagination_class = None

    def get_queryset(self):
        qs = Category.objects.select_related("parent")
        user = self.request.user
        if not (user.is_authenticated and user.is_admin_role):
            qs = qs.filter(is_active=True)
        return qs

    def perform_destroy(self, instance):
        if instance.children.exists() or instance.places.exists():
            raise ValidationError(
                "این دسته زیرمجموعه یا مکان دارد؛ ابتدا آن‌ها را منتقل کنید یا دسته را غیرفعال کنید."
            )
        instance.delete()


class TagViewSet(viewsets.ModelViewSet):
    queryset = Tag.objects.all()
    serializer_class = TagSerializer
    permission_classes = [IsAdminOrReadOnly]
    lookup_field = "slug"
    pagination_class = None

    def perform_destroy(self, instance):
        # Places store tag slugs (not FKs), so an in-use tag would leave dangling slugs.
        used = Place.objects.filter(tags__contains=[instance.slug]).count()
        if used:
            raise ValidationError(f"این تگ در {used} مکان استفاده شده و قابل حذف نیست.")
        instance.delete()


# --- Public places ------------------------------------------------------------------------


class PlaceViewSet(viewsets.ReadOnlyModelViewSet):
    """Approved places only. Lookup by slug."""

    permission_classes = [AllowAny]
    lookup_field = "slug"
    lookup_value_regex = "[^/]+"

    def get_serializer_class(self):
        return PlaceDetailSerializer if self.action == "retrieve" else PlaceCardSerializer

    def get_queryset(self):
        return card_queryset(Place.objects.approved()).prefetch_related("images")

    @extend_schema(parameters=PLACE_FILTER_PARAMS)
    def list(self, request, *args, **kwargs):
        filters = filters_from_request(request)
        results = (
            search_places(filters) if filters.open_at else card_queryset(filter_places(filters))
        )
        page = self.paginate_queryset(results)
        serializer = PlaceCardSerializer(page, many=True, context=self.get_serializer_context())
        return self.get_paginated_response(serializer.data)

    @extend_schema(parameters=[OpenApiParameter("section", str)])
    @action(detail=True, methods=["get"])
    def menu(self, request, slug=None):
        place = self.get_object()
        items = place.menu_items.filter(is_available=True)
        if section := request.query_params.get("section"):
            items = items.filter(section=section)
        return Response(grouped_menu(items, self.get_serializer_context()))

    @action(detail=True, methods=["get"])
    def activities(self, request, slug=None):
        place = self.get_object()
        data = ActivitySerializer(
            place.activities.filter(is_available=True),
            many=True,
            context=self.get_serializer_context(),
        ).data
        return Response(data)

    @action(
        detail=True,
        methods=["get", "post"],
        permission_classes=[IsAuthenticatedOrReadOnly],
        serializer_class=ReviewSerializer,
    )
    def reviews(self, request, slug=None):
        place = self.get_object()
        if request.method == "GET":
            qs = place.reviews.filter(is_visible=True).select_related("user")
            page = self.paginate_queryset(qs)
            return self.get_paginated_response(ReviewSerializer(page, many=True).data)
        serializer = ReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        review, created = Review.objects.update_or_create(
            user=request.user, place=place, defaults=serializer.validated_data
        )
        return Response(
            ReviewSerializer(review).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


# --- Management: business owners (own places) & admins (all places) -----------------------


class ManagePlaceViewSet(viewsets.ModelViewSet):
    serializer_class = PlaceManageSerializer
    permission_classes = [IsBusinessOwner]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_queryset(self):
        user = self.request.user
        qs = Place.objects.select_related("category", "city", "province", "owner")
        if not user.is_admin_role:
            return qs.filter(owner=user).order_by("-created_at")
        filters = filters_from_request(
            self.request,
            statuses=tuple(_csv(self.request.query_params.get("status"))) or tuple(PlaceStatus),
        )
        if not self.request.query_params.get("ordering"):
            filters.ordering = "newest"
        return filter_places(filters).select_related("category", "city", "province", "owner")

    @extend_schema(parameters=[*PLACE_FILTER_PARAMS, OpenApiParameter("status", str)])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def perform_create(self, serializer):
        user = self.request.user
        if user.is_admin_role:
            serializer.save(status=serializer.validated_data.get("status", PlaceStatus.APPROVED))
        else:
            serializer.save(owner=user, status=PlaceStatus.PENDING)

    def perform_update(self, serializer):
        place = serializer.instance
        if not self.request.user.is_admin_role and place.status == PlaceStatus.REJECTED:
            # An owner fixing a rejected place resubmits it for review.
            serializer.save(status=PlaceStatus.PENDING, status_reason="")
        else:
            serializer.save()

    # Moderation (admin only) --------------------------------------------------------------

    def _moderate(self, request, new_status, require_reason=False):
        place = self.get_object()
        serializer = StatusChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data.get("reason", "")
        if require_reason and not reason:
            raise ValidationError({"reason": "دلیل را بنویسید تا صاحب کسب‌وکار بداند چه باید کند."})
        set_place_status(place, new_status, reason)
        return Response(self.get_serializer(place).data)

    @extend_schema(request=StatusChangeSerializer, responses=PlaceManageSerializer)
    @action(detail=True, methods=["post"], permission_classes=[IsAdminRole])
    def approve(self, request, pk=None):
        return self._moderate(request, PlaceStatus.APPROVED)

    @extend_schema(request=StatusChangeSerializer, responses=PlaceManageSerializer)
    @action(detail=True, methods=["post"], permission_classes=[IsAdminRole])
    def reject(self, request, pk=None):
        return self._moderate(request, PlaceStatus.REJECTED, require_reason=True)

    @extend_schema(request=StatusChangeSerializer, responses=PlaceManageSerializer)
    @action(detail=True, methods=["post"], permission_classes=[IsAdminRole])
    def suspend(self, request, pk=None):
        return self._moderate(request, PlaceStatus.SUSPENDED, require_reason=True)

    @extend_schema(request=FeatureSerializer, responses=PlaceManageSerializer)
    @action(detail=True, methods=["post"], permission_classes=[IsAdminRole])
    def feature(self, request, pk=None):
        place = self.get_object()
        serializer = FeatureSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        place.is_featured = serializer.validated_data["is_featured"]
        place.save(update_fields=["is_featured"])
        return Response(self.get_serializer(place).data)

    @extend_schema(request=AdminScoreSerializer, responses=PlaceManageSerializer)
    @action(detail=True, methods=["post"], permission_classes=[IsAdminRole])
    def score(self, request, pk=None):
        place = self.get_object()
        serializer = AdminScoreSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        place.admin_score = serializer.validated_data["admin_score"]
        place.save(update_fields=["admin_score"])
        return Response(self.get_serializer(place).data)

    # Gallery ---------------------------------------------------------------------------

    @extend_schema(request=PlaceImageSerializer, responses=PlaceImageSerializer(many=True))
    @action(detail=True, methods=["get", "post"], serializer_class=PlaceImageSerializer)
    def images(self, request, pk=None):
        place = self.get_object()
        if request.method == "POST":
            if place.images.count() >= MAX_GALLERY_IMAGES:
                raise ValidationError(f"حداکثر {MAX_GALLERY_IMAGES} تصویر برای گالری مجاز است.")
            serializer = PlaceImageSerializer(data=request.data, context={"request": request})
            serializer.is_valid(raise_exception=True)
            serializer.save(place=place)
        data = PlaceImageSerializer(
            place.images.all(), many=True, context={"request": request}
        ).data
        return Response(data, status=201 if request.method == "POST" else 200)

    @action(
        detail=True,
        methods=["patch", "delete"],
        url_path=r"images/(?P<image_id>[0-9a-f]{24})",
        serializer_class=PlaceImageSerializer,
    )
    def image_detail(self, request, pk=None, image_id=None):
        place = self.get_object()
        image = get_object_or_404(PlaceImage, pk=parse_object_id(image_id), place=place)
        if request.method == "DELETE":
            image.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        serializer = PlaceImageSerializer(
            image,
            data={k: v for k, v in request.data.items() if k in ("caption", "order")},
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class PlaceChildViewSet(viewsets.ModelViewSet):
    """Base for /manage/places/{place_pk}/<children>/ with ownership checks."""

    permission_classes = [IsBusinessOwner]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    pagination_class = None
    model = None

    def get_place(self) -> Place:
        if not hasattr(self, "_place"):
            place = get_object_or_404(Place, pk=parse_object_id(self.kwargs["place_pk"]))
            user = self.request.user
            if not user.is_admin_role and place.owner_id != user.pk:
                raise PermissionDenied("شما فقط می‌توانید موارد متعلق به خودتان را تغییر دهید.")
            self._place = place
        return self._place

    def get_queryset(self):
        return self.model.objects.filter(place=self.get_place())

    limit_key: str = ""
    limit_message = ""

    def perform_create(self, serializer):
        place = self.get_place()
        limit = place.item_limits().get(self.limit_key)
        if limit is not None and self.get_queryset().count() >= limit:
            raise ValidationError(self.limit_message.format(limit=fa_digits(limit)))
        serializer.save(place=place)


class ManageMenuItemViewSet(PlaceChildViewSet):
    model = MenuItem
    limit_key = "menu"
    limit_message = (
        "حداکثر {limit} آیتم منو مجاز است. منوی کامل را با لینک منوی آنلاین یا QR کد اضافه کنید."
    )
    serializer_class = MenuItemSerializer


class ManageActivityViewSet(PlaceChildViewSet):
    model = Activity
    limit_key = "activities"
    limit_message = "برای فروشگاه‌ها حداکثر {limit} محصول شاخص مجاز است."
    serializer_class = ActivitySerializer


# --- Saved items --------------------------------------------------------------------------


class SavedItemViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = SavedItemSerializer
    permission_classes = [IsAuthenticated]

    @extend_schema(parameters=[OpenApiParameter("kind", str, enum=["place", "itinerary"])])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_queryset(self):
        qs = SavedItem.objects.filter(user=self.request.user).select_related(
            "place", "place__category", "place__city", "place__province"
        )
        if kind := self.request.query_params.get("kind"):
            qs = qs.filter(kind=kind)
        return qs

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class LandingPagesView(APIView):
    """City × category pairs that have approved places — for «کافه در تهران» pages & sitemap.

    A place counts for its own category and for its parent, so both «کافه» and «صبحانه‌سرا»
    pages exist when there is content behind them. `count` covers real places only (what may be
    indexed / put in the sitemap); `total` also includes sample places (what the UI may link to).
    """

    permission_classes = [AllowAny]

    def get(self, request):
        categories = {c.pk: c for c in Category.objects.all()}
        cities = {c.pk: c for c in City.objects.all()}
        counts: dict[tuple, list[int]] = {}
        rows = (
            Place.objects.approved()
            .values("city", "category", "is_sample")
            .annotate(n=Count("pk"))
            .values_list("city", "category", "is_sample", "n")
        )
        for city_id, category_id, is_sample, n in rows:
            category = categories.get(category_id)
            seen = set()
            while category is not None and category.pk not in seen:
                seen.add(category.pk)
                bucket = counts.setdefault((city_id, category.pk), [0, 0])
                bucket[1] += n
                if not is_sample:
                    bucket[0] += n
                category = categories.get(category.parent_id)
        data = [
            {
                "city": cities[city_id].slug,
                "city_name": cities[city_id].name,
                "category": categories[category_id].slug,
                "category_name": categories[category_id].name,
                "count": real,
                "total": total,
            }
            for (city_id, category_id), (real, total) in counts.items()
            if city_id in cities
        ]
        data.sort(key=lambda r: (-r["count"], -r["total"]))
        return Response(data)
