import pytest

from apps.core.models import SiteSettings
from apps.places.models import Place
from apps.places.ranking import (
    RankingWeights,
    composite_score,
    normalized_admin_score,
    normalized_user_score,
)

W = RankingWeights()  # 0.6 / 0.3 / 0.1, prior 3.5 × 5


def score(**kw):
    base = {"admin_score": 0, "user_rating_avg": 0, "user_rating_count": 0, "is_featured": False}
    return composite_score(**{**base, **kw}, weights=W)


class TestComponents:
    def test_admin_score_normalised_and_clamped(self):
        assert normalized_admin_score(10) == 1
        assert normalized_admin_score(5) == 0.5
        assert normalized_admin_score(14) == 1
        assert normalized_admin_score(-2) == 0
        assert normalized_admin_score(None) == 0

    def test_user_score_without_ratings_uses_prior(self):
        assert normalized_user_score(0, 0, prior_mean=3.5, prior_weight=5) == pytest.approx(0.625)

    def test_bayesian_smoothing_prefers_volume(self):
        one_perfect = normalized_user_score(5.0, 1, 3.5, 5)
        many_great = normalized_user_score(4.6, 50, 3.5, 5)
        assert many_great > one_perfect

    def test_user_score_bounds(self):
        assert normalized_user_score(5, 10_000, 3.5, 5) == pytest.approx(1, abs=1e-3)
        assert normalized_user_score(1, 10_000, 3.5, 5) == pytest.approx(0, abs=1e-3)


class TestComposite:
    def test_default_formula(self):
        # 0.6·0.8 + 0.3·user + 0.1·1
        user = normalized_user_score(4.5, 20, 3.5, 5)
        expected = 0.6 * 0.8 + 0.3 * user + 0.1
        got = score(admin_score=8, user_rating_avg=4.5, user_rating_count=20, is_featured=True)
        assert got == pytest.approx(expected, abs=1e-6)

    def test_admin_score_dominates(self):
        high_admin = score(admin_score=9, user_rating_avg=3.0, user_rating_count=10)
        high_users = score(admin_score=5, user_rating_avg=5.0, user_rating_count=10)
        assert high_admin > high_users

    def test_featured_breaks_ties(self):
        assert score(admin_score=7, is_featured=True) > score(admin_score=7)

    def test_weights_are_normalised_by_sum(self):
        doubled = RankingWeights(admin=1.2, user=0.6, featured=0.2)
        args = {"admin_score": 8, "user_rating_avg": 4, "user_rating_count": 3, "is_featured": True}
        assert composite_score(**args, weights=doubled) == pytest.approx(
            composite_score(**args, weights=W)
        )

    def test_zero_weights(self):
        zero = RankingWeights(admin=0, user=0, featured=0)
        assert (
            composite_score(
                admin_score=10,
                user_rating_avg=5,
                user_rating_count=9,
                is_featured=True,
                weights=zero,
            )
            == 0
        )


@pytest.mark.django_db
class TestPersistence:
    def test_rank_score_is_stored_on_save(self, make_place):
        place = make_place(admin_score=9, is_featured=True)
        assert place.rank_score == pytest.approx(place.compute_rank_score())
        assert Place.objects.get(pk=place.pk).rank_score > 0

    def test_review_updates_aggregates_and_rank(self, make_place, make_user):
        place = make_place(admin_score=6)
        before = place.rank_score
        for i, rating in enumerate([5, 5, 4]):
            place.reviews.create(user=make_user(email=f"r{i}@x.com"), rating=rating)
        place.refresh_from_db()
        assert place.user_rating_count == 3
        assert place.user_rating_avg == pytest.approx(4.67, abs=0.01)
        assert place.rank_score > before

    def test_changing_weights_recomputes_all_places(self, make_place):
        admin_heavy = make_place(admin_score=10)
        featured = make_place(admin_score=2, is_featured=True)
        assert admin_heavy.rank_score > featured.rank_score

        settings_obj = SiteSettings.get()
        settings_obj.ranking_weight_admin = 0.05
        settings_obj.ranking_weight_user = 0.05
        settings_obj.ranking_weight_featured = 0.9
        settings_obj.save()

        admin_heavy.refresh_from_db()
        featured.refresh_from_db()
        assert featured.rank_score > admin_heavy.rank_score

    def test_api_lists_by_rank(self, api, make_place):
        low = make_place(name="پایین", admin_score=3)
        high = make_place(name="بالا", admin_score=9)
        names = [p["name"] for p in api.get("/api/v1/places/").data["results"]]
        assert names.index(high.name) < names.index(low.name)
