from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend
from django.core.exceptions import ValidationError

from .identifiers import parse_identifier


class EmailOrPhoneBackend(ModelBackend):
    """Authenticate with either an email address or a mobile number."""

    def authenticate(self, request, username=None, password=None, **kwargs):
        identifier = username or kwargs.get("identifier") or kwargs.get("email")
        if not identifier or password is None:
            return None
        try:
            kind, value = parse_identifier(identifier)
        except ValidationError:
            return None
        User = get_user_model()
        try:
            user = User.objects.get(**{kind: value})
        except User.DoesNotExist:
            # Run the hasher anyway to reduce timing differences.
            User().set_password(password)
            return None
        if user.check_password(password) and self.user_can_authenticate(user):
            return user
        return None
