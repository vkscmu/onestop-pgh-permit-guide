"""
Development-only sign-in for the paid voice date harness
(``tests/voice-agent-date-smoke.mjs``). Never used by the application.

    python manage.py voice_fixture_session create   # prints one JSON line
    python manage.py voice_fixture_session delete KEY

``create`` signs in one stable fictional resident for 15 minutes and prints
the session cookie and a CSRF token. The identity never changes, so every run
shares the same daily voice quotas and reservations; do not rotate it or
clear its usage to get around limits.
"""

from __future__ import annotations

import json
import os
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import BACKEND_SESSION_KEY, HASH_SESSION_KEY, SESSION_KEY, get_user_model
from django.contrib.sessions.backends.db import SessionStore
from django.core.management.base import BaseCommand, CommandError
from django.middleware.csrf import _get_new_csrf_string

FIXTURE_EMAIL = "local-voice-date-verifier@example.invalid"
LIFETIME = timedelta(minutes=15)


class Command(BaseCommand):
    help = "Create or delete the short-lived development sign-in for the paid voice date check."

    def add_arguments(self, parser):
        parser.add_argument("action", choices=["create", "delete"])
        parser.add_argument("key", nargs="?")

    def handle(self, *args, action: str, key: str | None, **options):
        if (os.environ.get("RUN_LIVE_VOICE_DATES") != "1" or os.environ.get("RUN_LOCAL_VOICE_FIXTURE") != "1"
                or not settings.DEBUG or os.environ.get("REPLIT_DEPLOYMENT") == "1"):
            raise CommandError("Local voice fixture requires explicit development-only opt-in")
        if action == "delete":
            if not key:
                raise CommandError("Pass the session key to delete")
            SessionStore(session_key=key).delete()
            return

        user, _ = get_user_model().objects.get_or_create(
            email=FIXTURE_EMAIL, defaults={"first_name": "Example", "last_name": "Resident"})
        session = SessionStore()
        session[SESSION_KEY] = str(user.pk)
        session[BACKEND_SESSION_KEY] = "django.contrib.auth.backends.ModelBackend"
        session[HASH_SESSION_KEY] = user.get_session_auth_hash()
        # Short-lived even if the harness crashes before cleanup.
        session.set_expiry(int(LIFETIME.total_seconds()))
        session.create()
        csrf = _get_new_csrf_string()
        self.stdout.write(json.dumps({
            "userId": str(user.pk),
            "session": session.session_key,
            "cookie": f"{settings.SESSION_COOKIE_NAME}={session.session_key}; {settings.CSRF_COOKIE_NAME}={csrf}",
            "csrf": csrf,
        }))
