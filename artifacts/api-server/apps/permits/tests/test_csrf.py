"""Signed-in writes need Django's CSRF token in addition to the guide marker."""

from __future__ import annotations

import pytest

from apps.permits.tests.conftest import Api

pytestmark = pytest.mark.django_db


def test_signed_in_write_without_csrf_token_is_refused(owner):
    api = Api(owner, enforce_csrf_checks=True)
    assert api.post("/permit-drafts", {"name": "No token"}).status_code == 403


def test_signed_in_write_with_the_cookie_token_succeeds(owner):
    api = Api(owner, enforce_csrf_checks=True)
    assert api.get("/auth/user").status_code == 200
    token = api.client.cookies["csrftoken"].value
    created = api.post("/permit-drafts", {"name": "With token"}, HTTP_X_CSRFTOKEN=token)
    assert created.status_code == 201


def test_anonymous_typed_help_does_not_need_a_token(create):
    from apps.permits.tests.conftest import reply

    create.return_value = reply('{"answer": "ok"}')
    api = Api(enforce_csrf_checks=True)
    response = api.post("/intake/workflows/occupancy-only/help",
                        {"message": "Help", "draft": {"step": 0, "answers": {}, "coApplicants": []}}, guide=False)
    assert response.status_code != 403
