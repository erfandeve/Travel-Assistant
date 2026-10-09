import pytest
from rest_framework.test import APIClient


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache

    cache.clear()


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def make_user(db):
    from apps.accounts.models import Role, User

    def _make(email=None, phone=None, password="Str0ng-pass!", role=Role.USER, **extra):
        if not email and not phone:
            email = f"user{User.objects.count() + 1}@example.com"
        return User.objects.create_user(
            email=email, phone=phone, password=password, role=role, **extra
        )

    return _make


@pytest.fixture
def auth_api(api):
    from apps.accounts.tokens import tokens_for_user

    def _auth(user):
        api.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens_for_user(user)['access']}")
        return api

    return _auth
