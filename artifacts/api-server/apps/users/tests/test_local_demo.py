import pytest
from django.test import Client, override_settings

DEMO_MIDDLEWARE = "apps.users.demo.LocalDemoLoginMiddleware"


@pytest.mark.django_db
def test_demo_mode_signs_visitors_in():
    from django.conf import settings

    middleware = [*settings.MIDDLEWARE, DEMO_MIDDLEWARE]
    with override_settings(MIDDLEWARE=middleware):
        body = Client().get("/api/auth/user").json()
    assert "demo@localhost.invalid" in str(body)


@pytest.mark.django_db
def test_without_demo_mode_guests_stay_signed_out():
    body = Client().get("/api/auth/user").json()
    assert "demo@localhost.invalid" not in str(body)


@pytest.mark.django_db
def test_demo_account_is_not_staff_when_debug_is_off(settings):
    from apps.users.demo import _demo_user

    settings.DEBUG = False
    assert _demo_user().is_staff is False
