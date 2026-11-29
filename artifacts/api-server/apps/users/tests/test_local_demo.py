import importlib

import pytest
from django.core.exceptions import ImproperlyConfigured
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


def test_demo_mode_refused_when_debug_is_off(monkeypatch):
    monkeypatch.setenv("LOCAL_DEMO_MODE", "True")
    monkeypatch.setenv("DEBUG", "False")
    monkeypatch.setenv("SECRET_KEY", "x" * 60)
    import config.settings as settings_module

    with pytest.raises(ImproperlyConfigured):
        importlib.reload(settings_module)
    monkeypatch.delenv("LOCAL_DEMO_MODE")
    monkeypatch.delenv("DEBUG")
    importlib.reload(settings_module)
