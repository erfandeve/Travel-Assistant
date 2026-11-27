from datetime import timedelta

import pytest
from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework_simplejwt.tokens import AccessToken

from apps.accounts.identifiers import normalize_phone, parse_identifier
from apps.accounts.models import RevokedToken, Role, User

pytestmark = pytest.mark.django_db

PASSWORD = "Str0ng-pass!"


class TestIdentifiers:
    @pytest.mark.parametrize(
        "raw",
        ["09121234567", "۰۹۱۲۱۲۳۴۵۶۷", "+989121234567", "00989121234567", "9121234567"],
    )
    def test_phone_variants_normalise(self, raw):
        assert normalize_phone(raw) == "09121234567"

    @pytest.mark.parametrize("raw", ["0912123", "08121234567", "abc"])
    def test_invalid_phone(self, raw):
        with pytest.raises(ValidationError):
            normalize_phone(raw)

    def test_email_is_lowercased(self):
        assert parse_identifier(" Ali@Example.COM ") == ("email", "ali@example.com")


class TestRegister:
    url = "/api/v1/auth/register/"

    def test_register_with_email_returns_tokens(self, api):
        res = api.post(self.url, {"identifier": "a@b.com", "password": PASSWORD, "name": "علی"})
        assert res.status_code == 201, res.data
        assert res.data["user"]["role"] == Role.USER
        assert {"access", "refresh"} <= res.data.keys()
        assert AccessToken(res.data["access"])["role"] == Role.USER

    def test_register_with_phone(self, api):
        res = api.post(self.url, {"identifier": "۰۹۱۲۱۲۳۴۵۶۷", "password": PASSWORD})
        assert res.status_code == 201
        assert User.objects.get(phone="09121234567").email is None

    def test_multiple_phone_only_users_allowed(self, api):
        api.post(self.url, {"identifier": "09120000001", "password": PASSWORD})
        res = api.post(self.url, {"identifier": "09120000002", "password": PASSWORD})
        assert res.status_code == 201

    def test_register_business_owner(self, api):
        res = api.post(
            self.url, {"identifier": "o@b.com", "password": PASSWORD, "role": "business_owner"}
        )
        assert res.status_code == 201
        assert res.data["user"]["role"] == Role.BUSINESS_OWNER

    def test_cannot_self_register_as_admin(self, api):
        res = api.post(self.url, {"identifier": "x@b.com", "password": PASSWORD, "role": "admin"})
        assert res.status_code == 400
        assert "role" in res.data["errors"]

    def test_duplicate_identifier_rejected_in_persian(self, api, make_user):
        make_user(email="dup@b.com")
        res = api.post(self.url, {"identifier": "DUP@b.com", "password": PASSWORD})
        assert res.status_code == 400
        assert "قبلاً" in res.data["errors"]["identifier"][0]

    def test_weak_password_rejected(self, api):
        res = api.post(self.url, {"identifier": "w@b.com", "password": "12345678"})
        assert res.status_code == 400
        assert "password" in res.data["errors"]


class TestLoginRefreshLogout:
    def test_login_with_email_or_phone(self, api, make_user):
        make_user(email="l@b.com", phone="09351112233")
        for identifier in ["l@b.com", "09351112233", "+989351112233"]:
            res = api.post("/api/v1/auth/login/", {"identifier": identifier, "password": PASSWORD})
            assert res.status_code == 200, (identifier, res.data)
            assert res.data["user"]["email"] == "l@b.com"

    def test_wrong_password_persian_error(self, api, make_user):
        make_user(email="l@b.com")
        res = api.post("/api/v1/auth/login/", {"identifier": "l@b.com", "password": "nope-nope"})
        assert res.status_code == 400
        assert res.data["detail"] == "ایمیل/موبایل یا رمز عبور اشتباه است."

    def test_inactive_user_cannot_login(self, api, make_user):
        make_user(email="i@b.com", is_active=False)
        res = api.post("/api/v1/auth/login/", {"identifier": "i@b.com", "password": PASSWORD})
        assert res.status_code == 400

    def test_refresh_rotates_and_old_token_is_revoked(self, api, make_user):
        make_user(email="r@b.com")
        login = api.post("/api/v1/auth/login/", {"identifier": "r@b.com", "password": PASSWORD})
        old = login.data["refresh"]
        res = api.post("/api/v1/auth/refresh/", {"refresh": old})
        assert res.status_code == 200
        assert res.data["refresh"] != old
        # Parallel refresh within the grace window still succeeds…
        assert api.post("/api/v1/auth/refresh/", {"refresh": old}).status_code == 200
        # …but not after it.
        RevokedToken.objects.update(created_at=timezone.now() - timedelta(minutes=5))
        again = api.post("/api/v1/auth/refresh/", {"refresh": old})
        assert again.status_code == 401
        assert again.data["code"] == "token_not_valid"

    def test_refresh_picks_up_role_change(self, api, make_user):
        user = make_user(email="p@b.com")
        login = api.post("/api/v1/auth/login/", {"identifier": "p@b.com", "password": PASSWORD})
        user.role = Role.BUSINESS_OWNER
        user.save()
        res = api.post("/api/v1/auth/refresh/", {"refresh": login.data["refresh"]})
        assert AccessToken(res.data["access"])["role"] == Role.BUSINESS_OWNER

    def test_logout_revokes_refresh(self, api, make_user):
        make_user(email="o@b.com")
        login = api.post("/api/v1/auth/login/", {"identifier": "o@b.com", "password": PASSWORD})
        assert (
            api.post("/api/v1/auth/logout/", {"refresh": login.data["refresh"]}).status_code == 205
        )
        res = api.post("/api/v1/auth/refresh/", {"refresh": login.data["refresh"]})
        assert res.status_code == 401


class TestMe:
    def test_requires_auth_with_persian_message(self, api):
        res = api.get("/api/v1/auth/me/")
        assert res.status_code == 401
        assert res.data["detail"] == "برای ادامه باید وارد حساب کاربری شوید."

    def test_get_and_update_profile(self, auth_api, make_user):
        client = auth_api(make_user(email="m@b.com"))
        assert client.get("/api/v1/auth/me/").data["email"] == "m@b.com"
        res = client.patch("/api/v1/auth/me/", {"name": "مریم", "phone": "09121112233"})
        assert res.status_code == 200, res.data
        assert res.data["name"] == "مریم"
        assert res.data["phone"] == "09121112233"

    def test_user_cannot_escalate_role(self, auth_api, make_user):
        user = make_user(email="e@b.com")
        auth_api(user).patch("/api/v1/auth/me/", {"role": "admin"})
        user.refresh_from_db()
        assert user.role == Role.USER

    def test_cannot_remove_both_identifiers(self, auth_api, make_user):
        client = auth_api(make_user(email="n@b.com"))
        res = client.patch("/api/v1/auth/me/", {"email": ""}, format="json")
        assert res.status_code == 400

    def test_change_password(self, auth_api, make_user, api):
        client = auth_api(make_user(email="c@b.com"))
        res = client.post(
            "/api/v1/auth/change-password/",
            {"current_password": PASSWORD, "new_password": "An0ther-pass!"},
        )
        assert res.status_code == 200
        login = api.post(
            "/api/v1/auth/login/", {"identifier": "c@b.com", "password": "An0ther-pass!"}
        )
        assert login.status_code == 200


def test_otp_is_disabled_but_interface_exists(api):
    res = api.post("/api/v1/auth/otp/request/", {"identifier": "09121234567"})
    assert res.status_code == 501
    assert api.get("/api/v1/auth/options/").data == {"password": True, "otp": False}


def test_admin_role_implies_staff(make_user):
    assert make_user(email="ad@b.com", role=Role.ADMIN).is_staff


def test_health(api):
    assert api.get("/api/v1/health/").data["database"] is True


def test_password_change_signs_out_other_sessions(api, make_user, auth_api):
    import time

    user = make_user(email="sec@b.com")
    old = api.post("/api/v1/auth/login/", {"identifier": "sec@b.com", "password": PASSWORD}).data
    time.sleep(1.1)  # JWT iat has 1-second resolution
    res = auth_api(user).post(
        "/api/v1/auth/change-password/",
        {"current_password": PASSWORD, "new_password": "Brand-New-pass9"},
    )
    assert res.status_code == 200
    assert api.post("/api/v1/auth/refresh/", {"refresh": old["refresh"]}).status_code == 401
    assert api.post("/api/v1/auth/refresh/", {"refresh": res.data["refresh"]}).status_code == 200


class TestUsernameLogin:
    def test_admin_can_log_in_with_username(self, api, monkeypatch):
        from django.core.management import call_command

        monkeypatch.setenv("ADMIN_PASSWORD", "Admin-Pass-123")
        call_command("create_admin", "--username", "Boss.Admin", "--no-input", verbosity=0)
        user = User.objects.get(username="boss.admin")
        assert user.role == Role.ADMIN and user.is_superuser
        res = api.post(
            "/api/v1/auth/login/", {"identifier": "Boss.Admin", "password": "Admin-Pass-123"}
        )
        assert res.status_code == 200, res.data
        assert res.data["user"]["username"] == "boss.admin"

    def test_signup_with_username_is_rejected(self, api):
        res = api.post("/api/v1/auth/register/", {"identifier": "someone", "password": PASSWORD})
        assert res.status_code == 400

    def test_identifier_routing(self):
        assert parse_identifier("09121234567")[0] == "phone"
        assert parse_identifier("۰۹۱۲۱۲۳۴۵۶۷")[0] == "phone"
        assert parse_identifier("a@b.com")[0] == "email"
        assert parse_identifier("siteadmin") == ("username", "siteadmin")
        with pytest.raises(ValidationError):
            parse_identifier("1abc")
