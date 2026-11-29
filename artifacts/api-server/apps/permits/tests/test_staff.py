"""The staff admin page API: who may use it and what it can do."""

from __future__ import annotations

import pytest
from django.contrib.auth import get_user_model

from apps.permits.models import AiUsage
from apps.permits.tests.conftest import Api
from apps.users.models import AccessCode

pytestmark = pytest.mark.django_db
User = get_user_model()


@pytest.fixture
def staff(make_user):
    user = make_user("staff")
    user.is_staff = True
    user.save()
    return user


@pytest.fixture
def as_staff(staff):
    return Api(staff)


READS = ["/staff/access-codes", "/staff/usage", "/staff/users"]


@pytest.mark.parametrize("path", READS)
def test_guests_and_ordinary_residents_cannot_read(anon, as_owner, owner, path):
    assert anon.get(path).status_code == 401
    denied = as_owner.get(path)
    assert denied.status_code == 403
    assert denied.json()["accountId"] == owner.pk  # so an administrator can add it to STAFF_USER_IDS


def test_an_account_named_in_staff_user_ids_is_admitted(as_owner, owner, settings):
    settings.STAFF_USER_IDS = f"OTHER123, {owner.pk}"
    assert as_owner.get("/staff/access-codes").status_code == 200


def test_a_paused_staff_account_is_not_admitted(staff):
    staff.is_active = False
    staff.save()
    assert Api(staff).get("/staff/users").status_code in (401, 403)


def test_staff_create_list_and_revoke_codes(as_staff, staff):
    created = as_staff.post("/staff/access-codes", {"label": "Council aides", "maxUses": 5,
                                                    "expiresInDays": 7, "count": 2})
    assert created.status_code == 201
    codes = created.json()["codes"]
    assert len(codes) == 2 and codes[0]["status"] == "active" and codes[0]["maxUses"] == 5
    assert codes[0]["expiresAt"] and len(codes[0]["code"]) == 10
    assert AccessCode.objects.filter(created_by=staff).count() == 2

    code_id = codes[0]["id"]
    revoked = as_staff.patch(f"/staff/access-codes/{code_id}", {"isActive": False})
    assert revoked.json()["code"]["status"] == "revoked"
    assert not AccessCode.objects.usable().filter(pk=code_id).exists()
    assert as_staff.patch(f"/staff/access-codes/{code_id}", {"isActive": True}).json()["code"]["status"] == "active"
    assert len(as_staff.get("/staff/access-codes").json()["codes"]) == 2


@pytest.mark.parametrize("body", [
    {"maxUses": -1}, {"maxUses": "5"}, {"maxUses": True}, {"count": 0}, {"count": 51},
    {"expiresInDays": 0}, {"expiresInDays": 400},
])
def test_code_creation_rejects_bad_numbers(as_staff, body):
    assert as_staff.post("/staff/access-codes", body).status_code == 400
    assert AccessCode.objects.count() == 0


def test_code_writes_need_the_guide_marker(as_staff):
    assert as_staff.post("/staff/access-codes", {"maxUses": 1}, guide=False).status_code == 403


def test_redemptions_show_who_used_a_code(as_staff, make_user):
    code = AccessCode.objects.create(code="SHARED2026", label="Pilot", max_uses=0)
    code.consume(make_user("guest"))
    listed = as_staff.get("/staff/access-codes").json()["codes"][0]
    assert listed["uses"] == 1 and listed["redemptions"][0]["email"].startswith("guest-")


def test_usage_summary_counts_calls_tokens_and_errors(as_staff, owner, other):
    AiUsage.objects.create(user=owner, kind="help", prompt_tokens=100, completion_tokens=40)
    AiUsage.objects.create(user=owner, kind="help", prompt_tokens=10, completion_tokens=5)
    AiUsage.objects.create(user=other, kind="permit-need", ok=False, error_type="Timeout")
    data = as_staff.get("/staff/usage?days=7").json()
    assert data["totals"] == {"calls": 3, "errors": 1, "promptTokens": 110, "completionTokens": 45}
    assert data["byUser"][0]["email"] == owner.email and data["byUser"][0]["calls"] == 2
    assert {k["kind"]: k["calls"] for k in data["byKind"]} == {"help": 2, "permit-need": 1}
    assert data["recentErrors"][0]["errorType"] == "Timeout"
    assert len(data["byDay"]) == 1


def test_staff_can_pause_and_restore_a_resident(as_staff, owner):
    paused = as_staff.post(f"/staff/users/{owner.pk}/pause")
    assert paused.json()["user"]["isActive"] is False
    owner.refresh_from_db()
    assert owner.is_active is False
    assert Api(owner).get("/staff/users").status_code in (401, 403)
    assert as_staff.post(f"/staff/users/{owner.pk}/restore").json()["user"]["isActive"] is True


def test_staff_cannot_pause_themselves_or_another_admin(as_staff, staff, make_user):
    colleague = make_user("colleague")
    colleague.is_staff = True
    colleague.save()
    assert as_staff.post(f"/staff/users/{staff.pk}/pause").status_code == 400
    assert as_staff.post(f"/staff/users/{colleague.pk}/pause").status_code == 400


def test_user_list_has_recent_call_counts(as_staff, owner):
    AiUsage.objects.create(user=owner, kind="help")
    row = next(u for u in as_staff.get("/staff/users").json()["users"] if u["id"] == owner.pk)
    assert row["callsLast7Days"] == 1 and row["isActive"] is True
