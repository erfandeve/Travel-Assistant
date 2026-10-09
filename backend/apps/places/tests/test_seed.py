import pytest
from django.core.management import call_command

from apps.places.models import Category, City, Place, Province, Tag
from apps.places.seed_data.sample_places import CITY_PLACES

pytestmark = pytest.mark.django_db


def test_geo_and_taxonomy_seed_is_complete_and_idempotent(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    call_command("seed", "--no-samples", verbosity=0)
    call_command("seed", "--no-samples", verbosity=0)
    assert Province.objects.count() == 31
    assert City.objects.filter(is_capital=True).count() == 31
    assert City.objects.filter(slug__in=["tehran", "gorgan"]).count() == 2
    assert Category.objects.get(slug="fast-food").parent.slug == "restaurant"
    assert Tag.objects.filter(slug="burger").exists()


def test_sample_data_requirements():
    for city, rows in CITY_PLACES.items():
        assert len(rows) >= 15, city
        categories = {r["category"] for r in rows}
        assert len(categories) >= 8, city
        slugs = [r["slug"] for r in rows]
        assert len(slugs) == len(set(slugs))
        for row in rows:
            assert row.get("menu") or row.get("activities"), row["slug"]
            for item in row.get("menu", []):
                assert item[2] > 0


def test_sample_place_creation(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    call_command("seed", "--no-samples", verbosity=0)
    from apps.places.management.commands.seed import Command

    command = Command()
    row = CITY_PLACES["gorgan"][1]
    place = command._create_place(City.objects.get(slug="gorgan"), row, command._reviewers()[:3])
    place = Place.objects.get(pk=place.pk)
    assert place.is_sample and place.is_approved
    assert place.cover_thumb and place.logo_thumb
    assert place.images.count() == 2
    assert place.menu_items.filter(is_signature=True).count() == 1
    assert place.user_rating_count == 3
    assert "نمونه" in place.description
