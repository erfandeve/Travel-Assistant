import pytest

from apps.places.models import Place, PlaceStatus

pytestmark = pytest.mark.django_db

MANAGE = "/api/v1/manage/places/"


def place_payload(**extra):
    return {
        "name": "کافه جدید",
        "category": "fast-food",
        "city": "gorgan",
        "address": "گرگان، خیابان آزمایشی",
        "tags": ["burger"],
        "avg_cost_per_person": 300000,
        **extra,
    }


class TestRoles:
    def test_anonymous_and_normal_users_cannot_manage(
        self, api, auth_api, make_user, geo, taxonomy
    ):
        assert api.post(MANAGE, place_payload(), format="json").status_code == 401
        user = make_user(email="u@example.com")
        assert auth_api(user).post(MANAGE, place_payload(), format="json").status_code == 403

    def test_owner_creates_pending_place_and_cannot_set_admin_fields(
        self, auth_api, owner, geo, taxonomy
    ):
        res = auth_api(owner).post(
            MANAGE,
            place_payload(status="approved", admin_score=10, is_featured=True),
            format="json",
        )
        assert res.status_code == 201, res.data
        place = Place.objects.get(pk=res.data["id"])
        assert place.status == PlaceStatus.PENDING
        assert place.admin_score == 5.0
        assert place.is_featured is False
        assert place.owner_id == owner.pk
        assert place.province.slug == "golestan"

    def test_owner_sees_and_edits_only_own_places(self, auth_api, owner, make_user, make_place):
        mine = make_place(name="مال من", owner=owner)
        other_owner = make_user(email="other@example.com", role="business_owner")
        theirs = make_place(name="مال دیگری", owner=other_owner)
        client = auth_api(owner)

        listed = [p["name"] for p in client.get(MANAGE).data["results"]]
        assert listed == ["مال من"]
        assert (
            client.patch(f"{MANAGE}{mine.pk}/", {"name": "جدید"}, format="json").status_code == 200
        )
        assert (
            client.patch(f"{MANAGE}{theirs.pk}/", {"name": "هک"}, format="json").status_code == 404
        )
        assert client.delete(f"{MANAGE}{theirs.pk}/").status_code == 404
        theirs.refresh_from_db()
        assert theirs.name == "مال دیگری"

    def test_owner_cannot_touch_other_owners_menu(self, auth_api, owner, make_user, make_place):
        other = make_place(owner=make_user(email="o2@example.com", role="business_owner"))
        url = f"{MANAGE}{other.pk}/menu-items/"
        res = auth_api(owner).post(url, {"name": "x", "price": 1}, format="json")
        assert res.status_code == 403

    def test_owner_manages_own_menu_and_activities(self, auth_api, owner, make_place):
        place = make_place(owner=owner)
        client = auth_api(owner)
        res = client.post(
            f"{MANAGE}{place.pk}/menu-items/",
            {"name": "برگر", "price": 450000, "section": "fast_food", "is_signature": True},
            format="json",
        )
        assert res.status_code == 201, res.data
        item_id = res.data["id"]
        assert (
            client.patch(
                f"{MANAGE}{place.pk}/menu-items/{item_id}/", {"price": 470000}, format="json"
            ).data["price"]
            == 470000
        )
        res = client.post(
            f"{MANAGE}{place.pk}/activities/",
            {"name": "بولینگ", "price": 280000, "min_age": 12, "max_age": 6},
            format="json",
        )
        assert res.status_code == 400  # min_age > max_age

    def test_owner_cannot_moderate(self, auth_api, owner, make_place):
        place = make_place(owner=owner, status=PlaceStatus.PENDING)
        for action in ("approve", "reject", "suspend", "feature", "score"):
            res = auth_api(owner).post(f"{MANAGE}{place.pk}/{action}/", {}, format="json")
            assert res.status_code == 403, action

    def test_rejected_place_is_resubmitted_on_owner_edit(self, auth_api, owner, make_place):
        place = make_place(owner=owner, status=PlaceStatus.REJECTED, status_reason="عکس ندارد")
        auth_api(owner).patch(f"{MANAGE}{place.pk}/", {"description": "اصلاح شد"}, format="json")
        place.refresh_from_db()
        assert place.status == PlaceStatus.PENDING
        assert place.status_reason == ""


class TestAdmin:
    def test_admin_lists_all_and_filters_by_status(self, auth_api, admin_user, owner, make_place):
        make_place(name="الف", owner=owner, status=PlaceStatus.PENDING)
        make_place(name="ب")
        client = auth_api(admin_user)
        assert client.get(MANAGE).data["count"] == 2
        pending = client.get(MANAGE, {"status": "pending"}).data["results"]
        assert [p["name"] for p in pending] == ["الف"]

    def test_moderation_flow(self, auth_api, admin_user, make_place):
        place = make_place(status=PlaceStatus.PENDING)
        client = auth_api(admin_user)
        url = f"{MANAGE}{place.pk}/"
        assert client.post(f"{url}reject/", {}, format="json").status_code == 400  # reason needed
        res = client.post(f"{url}reject/", {"reason": "تصاویر کافی نیست"}, format="json")
        assert res.data["status"] == "rejected"
        assert res.data["status_reason"] == "تصاویر کافی نیست"
        assert client.post(f"{url}approve/", {}, format="json").data["status"] == "approved"
        assert client.post(f"{url}feature/", {"is_featured": True}, format="json").data[
            "is_featured"
        ]
        res = client.post(f"{url}score/", {"admin_score": 9.5}, format="json")
        assert res.data["admin_score"] == 9.5
        assert client.post(f"{url}score/", {"admin_score": 11}, format="json").status_code == 400

    def test_admin_creates_approved_place(self, auth_api, admin_user, geo, taxonomy):
        res = auth_api(admin_user).post(MANAGE, place_payload(admin_score=8), format="json")
        assert res.status_code == 201
        assert res.data["status"] == "approved"
        assert res.data["admin_score"] == 8

    def test_taxonomy_write_is_admin_only(self, api, auth_api, owner, admin_user, taxonomy):
        body = {"name": "بستنی", "slug": "ice-cream-shop", "kind": "food", "parent": "restaurant"}
        assert auth_api(owner).post("/api/v1/categories/", body, format="json").status_code == 403
        res = auth_api(admin_user).post("/api/v1/categories/", body, format="json")
        assert res.status_code == 201
        assert api.get("/api/v1/categories/").status_code == 200

    def test_category_cannot_become_its_own_descendant(self, auth_api, admin_user, taxonomy):
        res = auth_api(admin_user).patch(
            "/api/v1/categories/restaurant/", {"parent": "fast-food"}, format="json"
        )
        assert res.status_code == 400

    def test_settings_admin_only_and_validated(self, auth_api, owner, admin_user):
        assert auth_api(owner).get("/api/v1/admin/settings/").status_code == 403
        client = auth_api(admin_user)
        assert client.get("/api/v1/admin/settings/").data["ranking_weight_admin"] == 0.6
        bad = client.patch("/api/v1/admin/settings/", {"ranking_weight_admin": -1}, format="json")
        assert bad.status_code == 400
        ok = client.patch("/api/v1/admin/settings/", {"ranking_weight_user": 0.4}, format="json")
        assert ok.data["ranking_weight_user"] == 0.4

    def test_admin_user_management(self, auth_api, admin_user, make_user):
        target = make_user(email="t@example.com")
        client = auth_api(admin_user)
        res = client.patch(
            f"/api/v1/admin/users/{target.pk}/", {"role": "business_owner"}, format="json"
        )
        assert res.data["role"] == "business_owner"
        own = client.patch(f"/api/v1/admin/users/{admin_user.pk}/", {"role": "user"}, format="json")
        assert own.status_code == 400
        assert auth_api(target).get("/api/v1/admin/users/").status_code == 403


class TestReviewsAndSaved:
    def test_review_requires_login_and_upserts(self, api, auth_api, make_user, make_place):
        place = make_place()
        url = f"/api/v1/places/{place.slug}/reviews/"
        assert api.post(url, {"rating": 5}).status_code == 401
        client = auth_api(make_user(email="rev@example.com"))
        assert client.post(url, {"rating": 4, "text": "خوب"}).status_code == 201
        assert client.post(url, {"rating": 2}).status_code == 200  # update, not duplicate
        assert client.post(url, {"rating": 6}).status_code == 400
        place.refresh_from_db()
        assert (place.user_rating_count, place.user_rating_avg) == (1, 2.0)

    def test_saved_items_are_private(self, auth_api, make_user, make_place):
        place = make_place()
        alice, bob = make_user(email="a@example.com"), make_user(email="b@example.com")
        res = auth_api(alice).post(
            "/api/v1/saved/", {"kind": "place", "place_id": str(place.pk)}, format="json"
        )
        assert res.status_code == 201
        dup = auth_api(alice).post(
            "/api/v1/saved/", {"kind": "place", "place_id": str(place.pk)}, format="json"
        )
        assert dup.status_code == 400
        itinerary = {"title": "سه روز در گرگان", "days": []}
        res = auth_api(alice).post(
            "/api/v1/saved/", {"kind": "itinerary", "itinerary": itinerary}, format="json"
        )
        assert res.data["title"] == "سه روز در گرگان"
        assert auth_api(bob).get("/api/v1/saved/").data["count"] == 0
        saved_id = res.data["id"]
        assert auth_api(bob).delete(f"/api/v1/saved/{saved_id}/").status_code == 404

    def test_cannot_save_unapproved_or_invalid_place(self, auth_api, make_user, make_place):
        pending = make_place(status=PlaceStatus.PENDING)
        client = auth_api(make_user(email="s@example.com"))
        for place_id in (str(pending.pk), "not-an-id"):
            res = client.post(
                "/api/v1/saved/", {"kind": "place", "place_id": place_id}, format="json"
            )
            assert res.status_code == 400


def test_user_can_become_business_owner_and_get_fresh_tokens(auth_api, make_user):
    from rest_framework_simplejwt.tokens import AccessToken

    user = make_user(email="shop@example.com")
    res = auth_api(user).post("/api/v1/auth/become-business/")
    assert res.status_code == 200
    assert res.data["user"]["role"] == "business_owner"
    assert AccessToken(res.data["access"])["role"] == "business_owner"


def test_admin_stays_admin_when_calling_become_business(auth_api, admin_user):
    res = auth_api(admin_user).post("/api/v1/auth/become-business/")
    assert res.data["user"]["role"] == "admin"


def test_owner_dashboard_stats(auth_api, owner, make_user, make_place):
    place = make_place(owner=owner, ai_recommendation_count=7)
    fan = make_user(email="fan@example.com")
    place.saved_by.create(user=fan, kind="place", title=place.name)
    place.reviews.create(user=fan, rating=5)
    data = auth_api(owner).get(f"{MANAGE}{place.pk}/").data
    assert (data["ai_recommendation_count"], data["saved_count"], data["review_count"]) == (7, 1, 1)


def test_protected_deletes_return_persian_400(auth_api, admin_user, make_place, geo):
    make_place(city=geo["gorgan"], tags=["burger"])
    client = auth_api(admin_user)
    res = client.delete("/api/v1/cities/gorgan/")
    assert res.status_code == 400
    assert "وابسته" in res.data["detail"]
    assert client.delete("/api/v1/tags/burger/").status_code == 400
    assert (
        client.patch("/api/v1/tags/burger/", {"slug": "burgers"}, format="json").status_code == 400
    )
    assert client.delete("/api/v1/tags/pizza/").status_code == 204


class TestItemLimits:
    def test_menu_is_limited_to_seven_items(self, auth_api, owner, make_place, settings):
        settings.MENU_ITEMS_LIMIT = 7
        place = make_place(owner=owner)
        client = auth_api(owner)
        url = f"{MANAGE}{place.pk}/menu-items/"
        for i in range(7):
            assert (
                client.post(url, {"name": f"غذا {i}", "price": 1000}, format="json").status_code
                == 201
            )
        res = client.post(url, {"name": "هشتم", "price": 1000}, format="json")
        assert res.status_code == 400
        assert "۷" in res.data["detail"]
        assert client.get(f"{MANAGE}{place.pk}/").data["item_limits"] == {
            "menu": 7,
            "activities": None,
        }

    def test_shops_limited_to_ten_products_entertainment_unlimited(
        self, auth_api, owner, make_place, taxonomy, settings
    ):
        from apps.places.models import Category

        settings.SHOP_ITEMS_LIMIT = 10
        shop_cat = Category.objects.create(name="پوشاک", slug="clothing", kind="shopping")
        shop = make_place(owner=owner, category=shop_cat)
        fun = make_place(owner=owner, category=taxonomy["fun"])
        client = auth_api(owner)
        for i in range(10):
            res = client.post(
                f"{MANAGE}{shop.pk}/activities/", {"name": f"مانتو {i}", "price": 1}, format="json"
            )
            assert res.status_code == 201
        assert (
            client.post(
                f"{MANAGE}{shop.pk}/activities/", {"name": "x", "price": 1}, format="json"
            ).status_code
            == 400
        )
        for i in range(12):
            res = client.post(
                f"{MANAGE}{fun.pk}/activities/", {"name": f"بازی {i}", "price": 1}, format="json"
            )
            assert res.status_code == 201

    def test_menu_link_and_qr(self, auth_api, owner, make_place, api):
        from .conftest import image_upload

        place = make_place(owner=owner)
        client = auth_api(owner)
        res = client.patch(
            f"{MANAGE}{place.pk}/", {"menu_url": "https://menu.example.ir/cafe"}, format="json"
        )
        assert res.status_code == 200
        res = client.patch(
            f"{MANAGE}{place.pk}/", {"menu_qr": image_upload(size=(400, 400))}, format="multipart"
        )
        assert res.status_code == 200 and res.data["menu_qr"].endswith(".webp")
        public = api.get(f"/api/v1/places/{place.slug}/").data
        assert public["menu_url"] == "https://menu.example.ir/cafe"
        assert public["menu_qr"]
        bad = client.patch(f"{MANAGE}{place.pk}/", {"menu_url": "not a url"}, format="json")
        assert bad.status_code == 400
