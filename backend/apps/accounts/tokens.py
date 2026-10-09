from datetime import UTC, datetime, timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.settings import api_settings as jwt_settings
from rest_framework_simplejwt.tokens import RefreshToken


def add_user_claims(token, user):
    """Non-sensitive claims the frontend uses for UI decisions only.

    Authorization on the backend always re-reads the user from the database.
    """
    token["role"] = user.role
    token["name"] = user.name
    return token


def tokens_for_user(user) -> dict[str, str]:
    refresh = add_user_claims(RefreshToken.for_user(user), user)
    access = add_user_claims(refresh.access_token, user)
    return {"refresh": str(refresh), "access": str(access)}


def revoke_refresh(token: RefreshToken, reason: str = "logout") -> None:
    from .models import RevokedToken

    jti = token.payload.get(jwt_settings.JTI_CLAIM)
    if not jti:
        return
    RevokedToken.objects.get_or_create(
        jti=jti,
        defaults={
            "reason": reason,
            "user_id": token.payload.get(jwt_settings.USER_ID_CLAIM),
            "expires_at": datetime.fromtimestamp(token.payload["exp"], tz=UTC),
        },
    )


def ensure_not_revoked(token: RefreshToken) -> None:
    """Reject revoked refresh tokens.

    A token revoked by *rotation* is still accepted for a few seconds so that two
    parallel requests refreshing at the same moment don't log the user out.
    Tokens revoked by logout are never accepted again.
    """
    from .models import RevokedToken

    revoked = RevokedToken.objects.filter(jti=token.payload.get(jwt_settings.JTI_CLAIM)).first()
    if revoked is None:
        return
    grace = timedelta(seconds=getattr(settings, "JWT_REFRESH_REUSE_GRACE_SECONDS", 20))
    in_grace = (
        revoked.reason == RevokedToken.Reason.ROTATED
        and timezone.now() - revoked.created_at < grace
    )
    if not in_grace:
        raise InvalidToken("Token is revoked.")
