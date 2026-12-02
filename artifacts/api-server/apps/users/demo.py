"""Local-only "no sign-in" mode.

With LOCAL_DEMO_MODE=True every request that has no session is signed in as one
shared demo account, so the app can be demoed on a laptop without creating an
account or an access code. It is refused outright unless DEBUG is on (see
config/settings.py), so it can never be switched on in a deployed server.
"""

from __future__ import annotations

from django.conf import settings
from django.contrib.auth import get_user_model, login

DEMO_EMAIL = "demo@localhost.invalid"


def _demo_user():
    User = get_user_model()
    user, created = User.objects.get_or_create(
        email=DEMO_EMAIL, defaults={"is_staff": bool(settings.DEBUG)}
    )
    if created:
        user.set_unusable_password()
        user.save(update_fields=["password"])
    return user


class LocalDemoLoginMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if not request.user.is_authenticated:
            login(
                request,
                _demo_user(),
                backend="django.contrib.auth.backends.ModelBackend",
            )
        return self.get_response(request)
