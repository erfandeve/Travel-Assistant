from django.urls import path
from rest_framework.routers import SimpleRouter

from apps.accounts.admin_api import AdminUserViewSet

from . import views

router = SimpleRouter()
router.register("provinces", views.ProvinceViewSet, basename="province")
router.register("cities", views.CityViewSet, basename="city")
router.register("categories", views.CategoryViewSet, basename="category")
router.register("tags", views.TagViewSet, basename="tag")
router.register("places", views.PlaceViewSet, basename="place")
router.register("manage/places", views.ManagePlaceViewSet, basename="manage-place")
router.register(
    r"manage/places/(?P<place_pk>[0-9a-f]{24})/menu-items",
    views.ManageMenuItemViewSet,
    basename="manage-menu-item",
)
router.register(
    r"manage/places/(?P<place_pk>[0-9a-f]{24})/activities",
    views.ManageActivityViewSet,
    basename="manage-activity",
)
router.register("saved", views.SavedItemViewSet, basename="saved")
router.register("admin/users", AdminUserViewSet, basename="admin-user")

urlpatterns = [
    path("seo/landing-pages/", views.LandingPagesView.as_view(), name="landing-pages"),
    *router.urls,
]
