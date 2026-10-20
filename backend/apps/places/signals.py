from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from apps.core.models import SiteSettings

from .models import Place, Review


@receiver([post_save, post_delete], sender=Review)
def update_place_rating(sender, instance, **kwargs):
    place = Place.objects.filter(pk=instance.place_id).first()
    if place:
        place.refresh_rating_aggregates()


@receiver(post_save, sender=SiteSettings)
def recompute_rankings_on_weight_change(sender, instance, **kwargs):
    from .services import recompute_all_rank_scores

    recompute_all_rank_scores()


def _delete_files(instance, field_names):
    for name in field_names:
        field_file = getattr(instance, name, None)
        if field_file:
            field_file.delete(save=False)


@receiver(post_delete)
def delete_image_files(sender, instance, **kwargs):
    """Remove stored images (and thumbnails) when their row is deleted."""
    thumbnails = getattr(sender, "THUMBNAILS", None)
    if not thumbnails or sender._meta.app_label != "places":
        return
    fields = [*thumbnails.keys(), *(thumb for thumb, _ in thumbnails.values())]
    if sender is Place:
        fields.append("menu_qr")
    _delete_files(instance, fields)
