import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from .conftest import image_upload

pytestmark = pytest.mark.django_db

MANAGE = "/api/v1/manage/places/"


def test_cover_upload_is_converted_and_thumbnailed(auth_api, owner, make_place):
    place = make_place(owner=owner)
    res = auth_api(owner).patch(
        f"{MANAGE}{place.pk}/", {"cover": image_upload(size=(3000, 2000))}, format="multipart"
    )
    assert res.status_code == 200, res.data
    place.refresh_from_db()
    assert place.cover.name.endswith(".webp")
    with Image.open(place.cover.path) as img:
        assert max(img.size) <= 1920
    with Image.open(place.cover_thumb.path) as thumb:
        assert thumb.size == (640, 400)
    assert res.data["cover_thumb"].startswith("http")


def test_replacing_cover_regenerates_thumbnail_and_removes_old_files(auth_api, owner, make_place):
    import os

    place = make_place(owner=owner)
    client = auth_api(owner)
    client.patch(f"{MANAGE}{place.pk}/", {"cover": image_upload()}, format="multipart")
    place.refresh_from_db()
    old_thumb = place.cover_thumb.path
    client.patch(
        f"{MANAGE}{place.pk}/", {"cover": image_upload(color=(10, 10, 10))}, format="multipart"
    )
    place.refresh_from_db()
    assert place.cover_thumb.path != old_thumb
    assert not os.path.exists(old_thumb)


def test_rejects_non_images_and_oversized(auth_api, owner, make_place, settings):
    place = make_place(owner=owner)
    client = auth_api(owner)
    fake = SimpleUploadedFile("evil.jpg", b"<?php echo 1; ?>", content_type="image/jpeg")
    res = client.patch(f"{MANAGE}{place.pk}/", {"cover": fake}, format="multipart")
    assert res.status_code == 400
    settings.MAX_UPLOAD_IMAGE_MB = 0
    res = client.patch(f"{MANAGE}{place.pk}/", {"cover": image_upload()}, format="multipart")
    assert res.status_code == 400


def test_gallery_upload_and_delete(auth_api, owner, make_place):
    place = make_place(owner=owner)
    client = auth_api(owner)
    res = client.post(f"{MANAGE}{place.pk}/images/", {"image": image_upload()}, format="multipart")
    assert res.status_code == 201
    image_id = res.data[0]["id"]
    assert res.data[0]["thumb"]
    assert client.delete(f"{MANAGE}{place.pk}/images/{image_id}/").status_code == 204
    assert place.images.count() == 0


def test_menu_item_image(auth_api, owner, make_place):
    place = make_place(owner=owner)
    res = auth_api(owner).post(
        f"{MANAGE}{place.pk}/menu-items/",
        {"name": "پیتزا", "price": 500000, "image": image_upload(fmt="PNG", name="p.png")},
        format="multipart",
    )
    assert res.status_code == 201, res.data
    assert res.data["image"].endswith(".webp")
    assert res.data["image_thumb"]
