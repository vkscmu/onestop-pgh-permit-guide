"""Google sign-in through the local `pnpm dev` forwarding (Next.js -> Django).

The browser talks to http://localhost:3000; Next.js forwards /api to Django on
127.0.0.1:8000 with Host set to Django's address and the browser's host in
X-Forwarded-Host. Google must be sent the browser-facing callback, and the
callback must land in the same session that stored the OAuth state.
"""

from __future__ import annotations

from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

import pytest
from allauth.socialaccount.providers.oauth2.client import OAuth2Client, OAuth2Error
from django.conf import settings
from django.test import Client, override_settings

pytestmark = pytest.mark.django_db

REDIRECT_URL = "/api/_allauth/browser/v1/auth/provider/redirect"
CALLBACK_PATH = "/api/accounts/google/login/callback/"
FRONTEND = "http://localhost:3000"
VIA_PROXY = {"HTTP_HOST": "127.0.0.1:8000", "HTTP_X_FORWARDED_HOST": "localhost:3000"}

GOOGLE = {
    "google": {
        **settings.SOCIALACCOUNT_PROVIDERS["google"],
        "APP": {"client_id": "test-client.apps.googleusercontent.com", "secret": "test-secret", "key": ""},
    }
}


def start_google(client: Client) -> dict[str, list[str]]:
    response = client.post(
        REDIRECT_URL,
        {"provider": "google", "callback_url": f"{FRONTEND}/auth/callback?returnTo=%2Ffence", "process": "login"},
        **VIA_PROXY,
    )
    assert response.status_code == 302
    location = urlparse(response["Location"])
    assert location.netloc == "accounts.google.com"
    session_cookie = response.cookies[settings.SESSION_COOKIE_NAME]
    assert not session_cookie["domain"], "session cookie must stay host-only (the browser's localhost)"
    return parse_qs(location.query)


@override_settings(SOCIALACCOUNT_PROVIDERS=GOOGLE, USE_X_FORWARDED_HOST=True)
def test_google_gets_the_browser_facing_callback_and_the_state_round_trips():
    client = Client()
    query = start_google(client)
    assert query["redirect_uri"] == [f"{FRONTEND}{CALLBACK_PATH}"]

    seen = []

    def exchange(self, code, pkce_code_verifier=None, extra_data=None):
        seen.append(self.callback_url)
        raise OAuth2Error("no live Google in tests")

    with patch.object(OAuth2Client, "get_access_token", exchange):
        # Same browser session: the stashed state matches, so allauth proceeds
        # to the code exchange using the same redirect_uri Google was given.
        client.get(CALLBACK_PATH, {"state": query["state"][0], "code": "fake"}, **VIA_PROXY)
        assert seen == [f"{FRONTEND}{CALLBACK_PATH}"]

        # A different browser (no session) is stopped at the state check.
        Client().get(CALLBACK_PATH, {"state": query["state"][0], "code": "fake"}, **VIA_PROXY)
        assert len(seen) == 1

