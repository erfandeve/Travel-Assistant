import pytest

from apps.accounts.models import Role
from apps.core.models import ContactMessage

pytestmark = pytest.mark.django_db

PAYLOAD = {
    "name": "سارا",
    "contact": "sara@example.com",
    "subject": "همکاری",
    "message": "سلام، برای ثبت کافه سؤال داشتم.",
}


def test_public_can_send_and_admin_reads(api, make_user, auth_api):
    assert api.post("/api/v1/contact/", PAYLOAD, format="json").status_code == 201
    msg = ContactMessage.objects.get()
    assert not msg.is_read

    assert api.get("/api/v1/admin/contact-messages/").status_code == 401
    user = make_user(role=Role.USER)
    assert auth_api(user).get("/api/v1/admin/contact-messages/").status_code == 403

    admin = auth_api(make_user(email="boss@example.com", role=Role.ADMIN))
    res = admin.get("/api/v1/admin/contact-messages/?unread=true")
    assert res.status_code == 200 and res.json()["count"] == 1
    res = admin.patch(
        f"/api/v1/admin/contact-messages/{msg.pk}/",
        {"is_read": True, "message": "x"},
        format="json",
    )
    assert res.status_code == 200
    msg.refresh_from_db()
    assert msg.is_read and msg.message == PAYLOAD["message"]


def test_validation_and_honeypot(api):
    res = api.post("/api/v1/contact/", {**PAYLOAD, "message": "کوتاه"}, format="json")
    assert res.status_code == 400
    res = api.post("/api/v1/contact/", {**PAYLOAD, "website": "http://spam"}, format="json")
    assert res.status_code == 400
    assert not ContactMessage.objects.exists()


def test_throttled(api, settings):
    for _ in range(5):
        api.post("/api/v1/contact/", PAYLOAD, format="json")
    assert api.post("/api/v1/contact/", PAYLOAD, format="json").status_code == 429
