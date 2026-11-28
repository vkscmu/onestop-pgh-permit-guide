"""
Voice pilot: database-backed reservations, operator capacity, the signed-in
session and extraction endpoints, and the complete-date safeguards.

ElevenLabs is replaced at its single boundary (the signed URL call) and the
model at the OpenAI client; reservations and limits run against the real
tables in the test database.
"""

from __future__ import annotations

from datetime import datetime, timedelta

import pytest
from django.db import connection

from apps.permits import prompts
from apps.permits.models import VoiceEvent, VoiceUsage
from apps.permits.services import elevenlabs
from apps.permits.services.voice_budget import (
    VOICE_LIMITS, VoiceLimitError, provider_failure_reason, record_provider_failure, release_voice_request,
    reserve_voice,
)
from apps.permits.services.voice_capacity import voice_capacity
from apps.permits.services.voice_extraction import filter_date_changes, valid_calendar_date
from apps.permits.tests.conftest import race, reply
from apps.permits.views.voice import is_voice_operator


USAGE, EVENTS = VoiceUsage._meta.db_table, VoiceEvent._meta.db_table


def sql(statement: str) -> None:
    """Raw SQL written with the logical names voice_usage / voice_events."""
    with connection.cursor() as cursor:
        cursor.execute(statement.replace("voice_usage", USAGE).replace("voice_events", EVENTS))


def count() -> int:
    return VoiceUsage.objects.count()


def expire_leases() -> None:
    sql("UPDATE voice_usage SET lease_until = clock_timestamp() - interval '1 second'")


def denied(resident: str, kind: str) -> VoiceLimitError:
    with pytest.raises(VoiceLimitError) as caught:
        reserve_voice(resident, kind)
    assert caught.value.retry_after > 0
    return caught.value


def seconds_until(value: str) -> float:
    return (datetime.fromisoformat(value.replace("Z", "+00:00")) - datetime.now().astimezone()).total_seconds()


@pytest.mark.django_db(transaction=True)
def test_parallel_reconnects_reserve_only_one_session(db):
    def attempt():
        try:
            return reserve_voice("resident-a", "session")
        except VoiceLimitError as exc:
            return exc

    results = race(*[attempt for _ in range(12)])
    assert sum(not isinstance(r, VoiceLimitError) for r in results) == 1
    assert sum(isinstance(r, VoiceLimitError) for r in results) == 11
    assert count() == 1


@pytest.mark.django_db
class TestReservations:
    def test_concurrent_reservations_cannot_be_released_by_clients(self):
        first = reserve_voice("a", "session")
        reserve_voice("b", "session")
        denied("c", "session")
        release_voice_request(first)  # only extraction leases end early
        denied("a", "session")
        expire_leases()
        reserve_voice("c", "session")

    def test_resident_daily_quota_survives_released_extractions(self):
        for _ in range(10):
            release_voice_request(reserve_voice("a", "extract"))
        denied("a", "extract")
        reserve_voice("b", "extract")
        sql("UPDATE voice_usage SET created_at = clock_timestamp() - interval '25 hours', "
            "lease_until = clock_timestamp() - interval '1 second'")
        reserve_voice("a", "extract")

    def test_session_daily_quota_remains_after_leases_expire(self):
        for _ in range(3):
            reserve_voice("a", "session")
            expire_leases()
        denied("a", "session")

    def test_global_rolling_daily_budget(self):
        sql("""INSERT INTO voice_usage (id, resident, kind, created_at, lease_until)
               SELECT gen_random_uuid(), 'resident-' || n, 'session', clock_timestamp(),
                      clock_timestamp() - interval '1 second' FROM generate_series(1, 20) n""")
        assert denied("new-resident", "session").reason == "pilot_daily"

    def test_extraction_concurrency_releases_and_crash_leases_recover(self):
        ids = [reserve_voice(user, "extract") for user in "abcd"]
        denied("e", "extract")
        release_voice_request(ids[0])
        reserve_voice("e", "extract")
        expire_leases()
        reserve_voice("f", "extract")

    def test_persisted_reservations_determine_admission(self):
        # State written by an earlier server process, never seen by this one.
        sql("""INSERT INTO voice_usage (id, resident, kind, created_at, lease_until) VALUES
               (gen_random_uuid(), 'prior-process', 'session', clock_timestamp(),
                clock_timestamp() + interval '20 minutes')""")
        denied("prior-process", "session")
        reserve_voice("other-resident", "session")
        denied("third-resident", "session")

    def test_local_rejections_are_recorded_anonymously(self):
        reserve_voice("resident-secret-a", "session")
        denied("resident-secret-a", "session")
        reserve_voice("resident-secret-b", "session")
        denied("resident-secret-c", "session")
        rows = list(VoiceEvent.objects.order_by("created_at").values_list("kind", "outcome", "reason"))
        assert rows == [("session", "local_limit", "resident_active"),
                        ("session", "local_limit", "pilot_concurrent")]
        assert "resident-secret" not in repr(list(VoiceEvent.objects.values()))
        assert count() == 2  # a rejection does not consume quota

    def test_provider_failures_are_classified_separately(self):
        timeout = type("TimeoutError", (Exception,), {})
        assert provider_failure_reason(Exception("x"), 429) == "provider_rate_limited"
        assert provider_failure_reason(elevenlabs.ProviderError("x", 429)) == "provider_rate_limited"
        assert provider_failure_reason(timeout("x")) == "provider_timeout"
        assert provider_failure_reason(Exception("ReadTimeout")) == "provider_timeout"
        assert provider_failure_reason(Exception("x"), 503) == "provider_error"


@pytest.mark.django_db
class TestCapacity:
    def test_rolling_availability_recovery_and_failures_without_identities(self):
        # 17 of 20 sessions used; the oldest 23 hours ago, two still holding leases.
        sql("""INSERT INTO voice_usage (id, resident, kind, created_at, lease_until)
               SELECT gen_random_uuid(), 'resident-secret-' || n, 'session',
                      clock_timestamp() - interval '23 hours' + n * interval '1 minute',
                      clock_timestamp() - interval '1 second' FROM generate_series(1, 15) n""")
        sql("""INSERT INTO voice_usage (id, resident, kind, created_at, lease_until) VALUES
               (gen_random_uuid(), 'resident-secret-x', 'session', clock_timestamp(),
                clock_timestamp() + interval '20 minutes'),
               (gen_random_uuid(), 'resident-secret-y', 'session', clock_timestamp(),
                clock_timestamp() + interval '10 minutes')""")
        denied("resident-secret-z", "session")
        record_provider_failure("session", "provider_rate_limited")
        record_provider_failure("extract", "provider_timeout")
        sql("""INSERT INTO voice_events (id, kind, outcome, reason, created_at) VALUES
               (gen_random_uuid(), 'session', 'provider_failure', 'provider_error',
                clock_timestamp() - interval '3 hours')""")
        summary = voice_capacity()
        assert "resident-secret" not in repr(summary)
        session = next(o for o in summary["operations"] if o["kind"] == "session")
        assert session["usedLast24h"] == 17
        assert session["availableLast24h"] == 3
        assert session["status"] == "low"
        assert session["activeReservations"] == 2
        assert session["concurrentAvailable"] == 0
        assert 50 * 60 < seconds_until(session["nextDailyRecoveryAt"]) < 62 * 60
        assert 9 * 60 < seconds_until(session["nextConcurrentRecoveryAt"]) <= 10 * 60
        assert session["localLimits"]["last24h"]["pilot_concurrent"] == 1
        assert session["providerFailures"]["last24h"] == {
            "provider_rate_limited": 1, "provider_error": 1, "provider_timeout": 0}
        assert session["providerFailures"]["lastHour"] == {
            "provider_rate_limited": 1, "provider_error": 0, "provider_timeout": 0}
        assert len(session["hourly"]) == 24
        assert sum(h["used"] for h in session["hourly"]) == 17
        assert session["limits"]["pilotDaily"] == VOICE_LIMITS["session"]["global"]
        extract = next(o for o in summary["operations"] if o["kind"] == "extract")
        assert extract["status"] == "available"
        assert extract["nextDailyRecoveryAt"] is None
        assert extract["providerFailures"]["last24h"]["provider_timeout"] == 1

    def test_exhausted_pilot_reports_when_the_first_slot_returns(self):
        sql("""INSERT INTO voice_usage (id, resident, kind, created_at, lease_until)
               SELECT gen_random_uuid(), 'r' || n, 'session',
                      clock_timestamp() - interval '20 hours' + n * interval '1 hour',
                      clock_timestamp() - interval '1 second' FROM generate_series(0, 19) n""")
        session = next(o for o in voice_capacity()["operations"] if o["kind"] == "session")
        assert session["status"] == "exhausted"
        assert 3.9 * 3600 < seconds_until(session["nextDailyRecoveryAt"]) <= 4 * 3600

    def test_operator_view_requires_a_configured_operator(self, settings, owner, anon, as_owner, as_other, other):
        assert not is_voice_operator("a", "")
        assert is_voice_operator("a", " b, a ")
        assert not is_voice_operator(None, "a")
        settings.VOICE_OPERATOR_IDS = f"{owner.pk}"
        assert anon.get("/operator/voice-capacity").status_code == 401
        refused = as_other.get("/operator/voice-capacity")
        assert refused.status_code == 403 and refused.json()["accountId"] == other.pk
        ok = as_owner.get("/operator/voice-capacity")
        assert ok.status_code == 200 and ok["Cache-Control"] == "no-store"
        assert [o["kind"] for o in ok.json()["operations"]] == ["session", "extract"]
        settings.VOICE_OPERATOR_IDS = ""
        assert as_owner.get("/operator/voice-capacity").status_code == 403


@pytest.fixture
def signed_url(monkeypatch):
    calls = []

    def fake(agent_id, timeout=15):
        calls.append(agent_id)
        return "wss://fictional.invalid/conversation"

    monkeypatch.setattr(elevenlabs, "signed_conversation_url", fake)
    return calls


@pytest.mark.django_db
class TestVoiceSessions:
    def test_rejects_anonymous_and_non_json_issuance(self, anon, as_owner, signed_url):
        assert anon.post("/intake/voice/session", {}).status_code == 401
        not_json = as_owner.client.post("/api/intake/voice/session", data="not-json", content_type="text/plain")
        assert not_json.status_code == 403
        assert count() == 0 and signed_url == []

    def test_triage_uses_its_dedicated_agent_with_shared_quotas(self, owner, anon, as_owner, signed_url):
        assert anon.post("/intake/voice/triage-session", {}).status_code == 401
        response = as_owner.post("/intake/voice/triage-session", {})
        assert response.status_code == 200
        assert response.json() == {"signedUrl": "wss://fictional.invalid/conversation"}
        assert response["Cache-Control"] == "no-store"
        assert elevenlabs.PERMIT_TRIAGE_AGENT_ID and elevenlabs.PERMIT_TRIAGE_AGENT_ID != elevenlabs.PERMIT_AGENT_ID
        assert signed_url == [elevenlabs.PERMIT_TRIAGE_AGENT_ID]
        assert list(VoiceUsage.objects.values_list("resident", "kind")) == [(owner.pk, "session")]

    def test_cannot_bypass_cross_site_checks_or_capacity(self, as_owner, signed_url):
        cross = as_owner.post("/intake/voice/triage-session", {}, HTTP_SEC_FETCH_SITE="cross-site")
        assert cross.status_code == 403 and count() == 0
        assert as_owner.post("/intake/voice/session", {}).status_code == 200
        limited = as_owner.post("/intake/voice/triage-session", {})
        assert limited.status_code == 429
        assert int(limited["Retry-After"]) > 0
        assert signed_url == [elevenlabs.PERMIT_AGENT_ID]

    def test_provider_failure_keeps_the_reservation_and_is_recorded(self, monkeypatch, as_owner):
        def failing(agent_id, timeout=15):
            raise elevenlabs.ProviderError("Signed URL request failed", 429)

        monkeypatch.setattr(elevenlabs, "signed_conversation_url", failing)
        response = as_owner.post("/intake/voice/session", {})
        assert response.status_code == 503 and response["Retry-After"] == "60"
        assert count() == 1
        assert list(VoiceEvent.objects.values_list("outcome", "reason")) == [
            ("provider_failure", "provider_rate_limited")]


TURNS = [
    {"role": "user", "content": "Start December 31, 2027 and finish January 2, 2028."},
    {"role": "assistant", "content": "Start December 31, 2027 and end January 2, 2028. Correct?"},
    {"role": "user", "content": "Yes, correct."},
]


def proof(value):
    return {"value": value, "sourceTurnIndices": [0], "readbackTurnIndex": 1, "confirmationTurnIndex": 2}


@pytest.mark.django_db
class TestVoiceExtraction:
    def extraction(self, changes, evidence=None):
        return reply({"transcript": "Fictional transcript.", "answer": "Review.", "changes": changes,
                      "dateEvidence": evidence or {}})

    def test_confirmed_dates_pass_and_lease_is_released(self, owner, as_owner, create):
        create.return_value = self.extraction(
            [{"field": "startDate", "value": "2027-12-31"}, {"field": "endDate", "value": "2028-01-02"},
             {"field": "description", "value": "Repair sidewalk."}],
            {"startDate": proof("2027-12-31"), "endDate": proof("2028-01-02")})
        response = as_owner.post("/intake/voice/extract", {"turns": TURNS, "context": {}})
        assert response.status_code == 200
        assert [c["field"] for c in response.json()["changes"]] == ["startDate", "endDate", "description"]
        usage = VoiceUsage.objects.get(resident=owner.pk, kind="extract")
        assert usage.lease_until <= datetime.now().astimezone() + timedelta(seconds=1)

    def test_unconfirmed_dates_are_removed_with_an_honest_answer(self, as_owner, create):
        create.return_value = self.extraction([{"field": "startDate", "value": "2027-12-31"}])
        body = as_owner.post("/intake/voice/extract", {"turns": TURNS[:1], "context": {}}).json()
        assert body["changes"] == []
        assert "Start date was left out" in body["answer"] and "No safe changes" in body["answer"]

    def test_requires_sign_in_and_resident_speech(self, anon, as_owner, create):
        assert anon.post("/intake/voice/extract", {"turns": TURNS, "context": {}}).status_code == 401
        silent = as_owner.post("/intake/voice/extract",
                               {"turns": [{"role": "assistant", "content": "Hello?"}], "context": {}})
        assert silent.status_code == 400
        create.assert_not_called()
        assert count() == 0

    def test_model_failure_is_retryable_and_recorded(self, as_owner, create):
        create.side_effect = RuntimeError("provider down")
        response = as_owner.post("/intake/voice/extract", {"turns": TURNS, "context": {}})
        assert response.status_code == 503 and response["Retry-After"] == "60"
        assert VoiceEvent.objects.filter(kind="extract", outcome="provider_failure").count() == 1


class TestCompleteDates:
    def test_real_calendar_days_only(self):
        for date in ["2028-02-29", "2027-12-31", "2028-01-02"]:
            assert valid_calendar_date(date)
        for date in ["2027-02-29", "2027-04-31", "2027-13-01", "2027-00-10", "06/09/27", "2027-6-9",
                     "0000-01-01", "next Friday"]:
            assert not valid_calendar_date(date)

    def test_preserves_confirmed_cross_year_and_same_day_ranges(self):
        changes = [{"field": "startDate", "value": "2027-12-31"}, {"field": "endDate", "value": "2028-01-02"}]
        evidence = {"startDate": proof("2027-12-31"), "endDate": proof("2028-01-02")}
        assert filter_date_changes(changes, evidence, TURNS, {})[0] == changes
        same = [{"field": "startDate", "value": "2027-12-31"}, {"field": "endDate", "value": "2027-12-31"}]
        same_evidence = {"startDate": proof("2027-12-31"), "endDate": proof("2027-12-31")}
        assert len(filter_date_changes(same, same_evidence, TURNS, {})[0]) == 2

    def test_unconfirmed_dates_removed_while_other_suggestions_survive(self):
        change = {"field": "startDate", "value": "2027-12-31"}
        description = {"field": "description", "value": "Repair sidewalk."}
        for evidence in [None, {}, {"startDate": proof("2027-12-30")},
                         {"startDate": {**proof(change["value"]), "confirmationTurnIndex": 0}},
                         {"startDate": {**proof(change["value"]), "sourceTurnIndices": [1]}}]:
            safe, notes = filter_date_changes([change, description], evidence, TURNS, {})
            assert safe == [description] and notes

    def test_rejects_reversed_ranges_and_conflicts_with_saved_dates(self):
        changes = [{"field": "startDate", "value": "2028-01-02"}, {"field": "endDate", "value": "2027-12-31"}]
        evidence = {"startDate": proof("2028-01-02"), "endDate": proof("2027-12-31")}
        assert filter_date_changes(changes, evidence, TURNS, {})[0] == []
        assert filter_date_changes([changes[0]], evidence, TURNS, {"endDate": "2027-12-31"})[0] == []
        assert filter_date_changes([changes[1]], evidence, TURNS, {"startDate": "2028-01-02"})[0] == []

    def test_agent_policy_updates_are_idempotent(self):
        base = "Existing guide. Context: {{intake_context}}"
        updated = prompts.with_date_policy(base)
        assert updated.startswith(base)
        assert prompts.with_date_policy(updated) == updated
        assert updated.count(prompts.DATE_POLICY_START) == 1
        with pytest.raises(ValueError):
            prompts.with_date_policy(base + prompts.DATE_POLICY_START)
