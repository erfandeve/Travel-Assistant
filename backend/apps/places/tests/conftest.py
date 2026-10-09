import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from apps.accounts.models import Role
from apps.places.models import Category, City, Place, PlaceStatus, Province, Tag


@pytest.fixture(autouse=True)
def _media_tmp(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path / "media"


@pytest.fixture
def geo(db):
    golestan = Province.objects.create(name="گلستان", slug="golestan")
    tehran_p = Province.objects.create(name="تهران", slug="tehran")
    return {
        "gorgan": City.objects.create(name="گرگان", slug="gorgan", province=golestan),
        "tehran": City.objects.create(name="تهران", slug="tehran", province=tehran_p),
    }


@pytest.fixture
def taxonomy(db):
    restaurant = Category.objects.create(name="رستوران", slug="restaurant", kind="food")
    fast_food = Category.objects.create(
        name="فست‌فود", slug="fast-food", kind="food", parent=restaurant
    )
    fun = Category.objects.create(name="مرکز تفریحی", slug="entertainment", kind="entertainment")
    for slug, name in [("burger", "برگر"), ("pizza", "پیتزا"), ("family", "خانوادگی")]:
        Tag.objects.create(slug=slug, name=name)
    return {"restaurant": restaurant, "fast_food": fast_food, "fun": fun}


@pytest.fixture
def make_place(geo, taxonomy):
    counter = {"n": 0}

    def _make(**overrides):
        counter["n"] += 1
        data = {
            "name": f"مکان {counter['n']}",
            "category": taxonomy["fast_food"],
            "city": geo["tehran"],
            "province": geo["tehran"].province,
            "address": "آدرس آزمایشی",
            "status": PlaceStatus.APPROVED,
            "avg_cost_per_person": 400_000,
            "admin_score": 5,
        }
        data.update(overrides)
        if "city" in overrides and "province" not in overrides:
            data["province"] = overrides["city"].province
        return Place.objects.create(**data)

    return _make


@pytest.fixture
def owner(make_user):
    return make_user(email="owner@example.com", role=Role.BUSINESS_OWNER)


@pytest.fixture
def admin_user(make_user):
    return make_user(email="admin@example.com", role=Role.ADMIN)


def image_upload(name="photo.jpg", size=(1200, 800), fmt="JPEG", color=(200, 120, 40)):
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, format=fmt)
    return SimpleUploadedFile(name, buffer.getvalue(), content_type=f"image/{fmt.lower()}")
