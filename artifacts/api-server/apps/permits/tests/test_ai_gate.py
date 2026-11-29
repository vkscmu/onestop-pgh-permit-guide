"""Typed AI help needs an account, and every model call is logged without content."""

from __future__ import annotations

from types import SimpleNamespace

import pytest

from apps.permits.models import AiUsage
from apps.permits.tests.conftest import reply

pytestmark = pytest.mark.django_db

DRAFT = {"message": "What is a pole permit?", "context": {}}
AI_PATHS = [
    ("/intake/help", DRAFT),
    ("/intake/fence/help", DRAFT),
    ("/intake/ez/mechanical/help", DRAFT),
    ("/intake/workflows/occupancy-only/help",
     {"message": "Help", "draft": {"step": 0, "answers": {}, "coApplicants": []}}),
    ("/intake/permit-need", {"turns": [{"role": "user", "content": "Build a deck"}]}),
]


@pytest.fixture(autouse=True)
def gate_on(settings):
    settings.AI_HELP_REQUIRES_LOGIN = True


@pytest.mark.parametrize(("path", "body"), AI_PATHS)
def test_guests_are_turned_away_before_any_model_call(anon, create, path, body):
    response = anon.post(path, body, guide=False)
    assert response.status_code == 401
    assert "Sign in" in response.json()["error"]
    create.assert_not_called()
    assert AiUsage.objects.count() == 0


def test_guests_still_get_local_field_checks_but_not_the_ai_ones(anon, create):
    local = anon.post("/intake/check", {"field": "email", "value": "nope", "context": {}}, guide=False)
    assert local.status_code == 200 and local.json()["status"] == "invalid"
    ai_check = anon.post("/intake/check", {"field": "description", "value": "Replace sidewalk", "context": {}},
                         guide=False)
    assert ai_check.status_code == 401
    create.assert_not_called()


def test_county_lookup_stays_open_to_guests(anon):
    assert anon.post("/intake/location", {"address": ""}, guide=False).status_code != 401


def test_guest_requests_do_not_use_up_the_shared_request_window(anon):
    from apps.permits.views.base import intake_limiter

    for _ in range(200):
        anon.post("/intake/help", DRAFT, guide=False)
    assert intake_limiter.window_count == 0


def test_signed_in_help_is_logged_with_counts_only(as_owner, owner, create):
    response = SimpleNamespace(
        choices=reply("Pole permits are for utilities.").choices,
        usage=SimpleNamespace(prompt_tokens=120, completion_tokens=45),
    )
    create.return_value = response
    assert as_owner.post("/intake/help", DRAFT, guide=False).status_code == 200
    row = AiUsage.objects.get()
    assert (row.user_id, row.kind, row.ok) == (owner.pk, "help", True)
    assert (row.prompt_tokens, row.completion_tokens) == (120, 45)
    stored = " ".join(str(v) for v in vars(row).values())
    assert "pole permit" not in stored.lower()


def test_provider_failures_are_logged_as_errors(as_owner, owner, create):
    create.side_effect = RuntimeError("secret provider detail")
    assert as_owner.post("/intake/workflows/occupancy-only/help",
                         {"message": "Help", "draft": {"step": 0, "answers": {}, "coApplicants": []}},
                         guide=False).status_code == 503
    row = AiUsage.objects.get()
    assert (row.kind, row.workflow, row.ok, row.error_type) == (
        "workflow-guide", "occupancy-only", False, "RuntimeError")
    assert "secret" not in row.error_type


def test_the_gate_can_be_turned_off(anon, create, settings):
    settings.AI_HELP_REQUIRES_LOGIN = False
    create.return_value = reply("Fine.")
    assert anon.post("/intake/help", DRAFT, guide=False).status_code == 200
    assert AiUsage.objects.get().user_id is None
