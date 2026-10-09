"""Composite ranking.

score = w_admin · (admin_score / 10)
      + w_user  · normalised Bayesian user rating
      + w_featured · (1 if featured else 0)

All three components are in [0, 1]. Weights come from ``SiteSettings`` so admins can tune them;
the score is divided by the weight sum so it always stays in [0, 1].
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class RankingWeights:
    admin: float = 0.6
    user: float = 0.3
    featured: float = 0.1
    prior_mean: float = 3.5
    prior_weight: float = 5.0

    @classmethod
    def from_settings(cls) -> "RankingWeights":
        from apps.core.models import SiteSettings

        s = SiteSettings.get()
        return cls(
            admin=s.ranking_weight_admin,
            user=s.ranking_weight_user,
            featured=s.ranking_weight_featured,
            prior_mean=s.rating_prior_mean,
            prior_weight=s.rating_prior_weight,
        )


def normalized_admin_score(admin_score: float | None) -> float:
    if admin_score is None:
        return 0.0
    return min(max(admin_score, 0.0), 10.0) / 10.0


def normalized_user_score(avg: float | None, count: int, prior_mean: float, prior_weight: float):
    """Bayesian average of 1–5 ratings, mapped to [0, 1]."""
    count = max(count or 0, 0)
    avg = avg or 0.0
    smoothed = (prior_mean * prior_weight + avg * count) / (prior_weight + count or 1)
    return min(max((smoothed - 1.0) / 4.0, 0.0), 1.0)


def composite_score(
    *,
    admin_score: float | None,
    user_rating_avg: float | None,
    user_rating_count: int,
    is_featured: bool,
    weights: RankingWeights,
) -> float:
    total = weights.admin + weights.user + weights.featured
    if total <= 0:
        return 0.0
    score = (
        weights.admin * normalized_admin_score(admin_score)
        + weights.user
        * normalized_user_score(
            user_rating_avg, user_rating_count, weights.prior_mean, weights.prior_weight
        )
        + weights.featured * (1.0 if is_featured else 0.0)
    )
    return round(score / total, 6)
