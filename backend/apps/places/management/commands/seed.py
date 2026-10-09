"""Seed geography, taxonomy and SAMPLE places.

python manage.py seed                    # everything (idempotent)
python manage.py seed --reset-samples    # delete & recreate sample places
python manage.py seed --no-samples       # only provinces/cities/categories/tags
"""

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.core.images import validate_and_process_upload
from apps.places.models import (
    Activity,
    Category,
    City,
    MenuItem,
    Place,
    PlaceImage,
    PlaceStatus,
    Province,
    Review,
    Tag,
)
from apps.places.seed_data import artwork
from apps.places.seed_data.geo import PROVINCES
from apps.places.seed_data.sample_places import CITY_PLACES, HOURS, REVIEW_TEXTS
from apps.places.seed_data.taxonomy import CATEGORIES, TAGS

SAMPLE_REVIEWERS = 12
SAMPLE_NOTE = "\n\n— این مکان «داده‌ی نمونه» است و فقط برای نمایش و آزمایش ساخته شده است."


def _image(seed: str, pictogram: str, size, badge=False):
    raw = artwork.render(seed, pictogram, size=size, badge=badge)
    upload = SimpleUploadedFile(f"{seed}.jpg", raw, content_type="image/jpeg")
    return validate_and_process_upload(upload)


def _ratings_for(avg: float, count: int) -> list[int]:
    """A list of 1–5 ratings whose mean is close to ``avg``."""
    if count <= 0:
        return []
    low = max(1, min(4, int(avg)))
    n_high = round((avg - low) * count)
    return [low + 1] * n_high + [low] * (count - n_high)


class Command(BaseCommand):
    help = "Seed provinces, cities, categories, tags and sample places (Gorgan & Tehran)."

    def add_arguments(self, parser):
        parser.add_argument("--no-samples", action="store_true", help="Skip sample places.")
        parser.add_argument(
            "--reset-samples", action="store_true", help="Delete existing sample places first."
        )

    def handle(self, *args, **options):
        self.seed_geography()
        self.seed_taxonomy()
        if options["reset_samples"]:
            deleted = 0
            for place in Place.objects.filter(is_sample=True):
                place.delete()  # per-object delete so image files are removed too
                deleted += 1
            self.stdout.write(f"Deleted {deleted} sample places.")
        if not options["no_samples"]:
            self.seed_samples()
        self.stdout.write(self.style.SUCCESS("Seeding complete."))

    # --- Geography & taxonomy -----------------------------------------------------------

    def seed_geography(self):
        cities = 0
        for order, (name, slug, city_rows) in enumerate(PROVINCES, start=1):
            province, _ = Province.objects.update_or_create(
                slug=slug, defaults={"name": name, "order": order}
            )
            for index, (city_name, city_slug, lat, lng) in enumerate(city_rows):
                City.objects.update_or_create(
                    slug=city_slug,
                    defaults={
                        "name": city_name,
                        "province": province,
                        "is_capital": index == 0,
                        "latitude": lat,
                        "longitude": lng,
                    },
                )
                cities += 1
        self.stdout.write(f"Provinces: {len(PROVINCES)}, cities: {cities}")

    def seed_taxonomy(self):
        for slug, name, kind, icon, parent_slug, order in CATEGORIES:
            parent = Category.objects.get(slug=parent_slug) if parent_slug else None
            Category.objects.update_or_create(
                slug=slug,
                defaults={
                    "name": name,
                    "kind": kind,
                    "icon": icon,
                    "parent": parent,
                    "order": order,
                },
            )
        for slug, name, kind in TAGS:
            Tag.objects.update_or_create(slug=slug, defaults={"name": name, "kind": kind})
        self.stdout.write(f"Categories: {len(CATEGORIES)}, tags: {len(TAGS)}")

    # --- Samples --------------------------------------------------------------------------

    def _reviewers(self):
        User = get_user_model()
        users = []
        for i in range(1, SAMPLE_REVIEWERS + 1):
            user, created = User.objects.get_or_create(
                email=f"sample-reviewer-{i}@example.invalid",
                defaults={"name": f"کاربر نمونه {i}"},
            )
            if created:
                user.set_unusable_password()
                user.save(update_fields=["password"])
            users.append(user)
        return users

    def seed_samples(self):
        reviewers = self._reviewers()
        created = 0
        for city_slug, rows in CITY_PLACES.items():
            city = City.objects.select_related("province").get(slug=city_slug)
            for row in rows:
                if Place.objects.filter(slug=row["slug"]).exists():
                    continue
                self._create_place(city, row, reviewers)
                created += 1
                self.stdout.write(f"  + {row['name']}")
        self.stdout.write(f"Sample places created: {created}")

    def _create_place(self, city, row, reviewers):
        category = Category.objects.get(slug=row["category"])
        pictogram = artwork.pictogram_for(row["category"], row.get("tags"))
        place = Place(
            slug=row["slug"],
            name=row["name"],
            category=category,
            tags=row.get("tags", []),
            short_description=row.get("short", ""),
            description=row.get("description", "") + SAMPLE_NOTE,
            province=city.province,
            city=city,
            address=row["address"],
            latitude=row.get("lat"),
            longitude=row.get("lng"),
            phone=row.get("phone", ""),
            instagram=row.get("instagram", ""),
            opening_hours=HOURS[row["hours"]],
            hours_note=row.get("hours_note", ""),
            price_level=row["price_level"],
            avg_cost_per_person=row["avg_cost"],
            admin_score=row["admin_score"],
            is_featured=row.get("featured", False),
            status=PlaceStatus.APPROVED,
            reviewed_at=timezone.now(),
            is_sample=True,
        )
        place.cover = _image(f"{row['slug']}-cover", pictogram, (1600, 1000))
        place.logo = _image(f"{row['slug']}-logo", pictogram, (400, 400), badge=True)
        place.save()

        for index in range(2):
            PlaceImage.objects.create(
                place=place,
                image=_image(f"{row['slug']}-gallery-{index}", pictogram, (1600, 1000)),
                order=index,
            )

        for order, (name, section, price, description, signature) in enumerate(row.get("menu", [])):
            item = MenuItem(
                place=place,
                name=name,
                section=section,
                price=price,
                description=description,
                is_signature=signature,
                order=order,
            )
            if signature or order < 2:
                item_picto = "cup" if "drink" in section else pictogram
                item.image = _image(f"{row['slug']}-menu-{order}", item_picto, (800, 800))
            item.save()

        for order, (name, price, unit, duration, min_age, description) in enumerate(
            row.get("activities", [])
        ):
            activity = Activity(
                place=place,
                name=name,
                price=price,
                price_unit=unit,
                duration_minutes=duration,
                min_age=min_age,
                description=description,
                order=order,
            )
            if order < 2:
                activity.image = _image(f"{row['slug']}-activity-{order}", pictogram, (1200, 750))
            activity.save()

        avg, count = row.get("rating", (0, 0))
        for user, rating in zip(
            reviewers, _ratings_for(avg, min(count, len(reviewers))), strict=False
        ):
            texts = REVIEW_TEXTS[rating]
            Review.objects.create(
                user=user, place=place, rating=rating, text=texts[len(user.name) % len(texts)]
            )
        return place
