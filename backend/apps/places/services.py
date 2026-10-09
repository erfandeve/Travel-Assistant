"""Domain operations shared by API views, admin actions, the seed command and AI tools."""

from django.utils import timezone

from .models import Place, PlaceStatus
from .ranking import RankingWeights


def recompute_all_rank_scores(batch_size: int = 500) -> int:
    weights = RankingWeights.from_settings()
    updated, batch = 0, []
    for place in Place.objects.only(
        "pk", "admin_score", "user_rating_avg", "user_rating_count", "is_featured", "rank_score"
    ).iterator():
        place.rank_score = place.compute_rank_score(weights)
        batch.append(place)
        if len(batch) >= batch_size:
            updated += Place.objects.bulk_update(batch, ["rank_score"])
            batch = []
    if batch:
        updated += Place.objects.bulk_update(batch, ["rank_score"])
    return updated


def set_place_status(place: Place, status: str, reason: str = "") -> Place:
    place.status = status
    place.status_reason = reason if status in (PlaceStatus.REJECTED, PlaceStatus.SUSPENDED) else ""
    place.reviewed_at = timezone.now()
    place.save(update_fields=["status", "status_reason", "reviewed_at"])
    return place
