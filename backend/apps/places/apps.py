from django.apps import AppConfig


class PlacesConfig(AppConfig):
    name = "apps.places"
    label = "places"
    verbose_name = "مکان‌ها"

    def ready(self):
        from . import signals  # noqa: F401
