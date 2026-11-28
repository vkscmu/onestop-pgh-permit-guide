"""
Voice pilot reservations.

Rolling 24-hour quotas survive restarts and cannot double-spend across
replicas. A signed URL may be used for 15 minutes, then a call may run for 10
minutes, so a session reserves 26 minutes and that reservation is never
released on a browser's assertion. No audio, transcript or signed URL is kept.
"""

from __future__ import annotations

import math
import uuid
from datetime import datetime, timedelta

from django.db import connection, transaction

from apps.permits.models import VoiceEvent, VoiceUsage

VOICE_LIMITS = {
    "session": {"resident": 3, "global": 20, "concurrent": 2, "leaseSeconds": 26 * 60},
    "extract": {"resident": 10, "global": 100, "concurrent": 4, "leaseSeconds": 150},
}
ADVISORY_LOCK = 718342019
EVENT_RETENTION = timedelta(days=7)
DAY = timedelta(days=1)


class VoiceLimitError(Exception):
    def __init__(self, retry_after: int, reason: str = "pilot_daily"):
        self.retry_after = retry_after
        self.reason = reason
        super().__init__(
            f"The voice pilot has reached a safety limit. Try again in {math.ceil(retry_after / 60)} "
            "minute(s). The form and typed help are still available."
        )


def _now() -> datetime:
    if connection.vendor == "postgresql":
        with connection.cursor() as cursor:
            cursor.execute("SELECT clock_timestamp()")
            return cursor.fetchone()[0]
    from django.utils import timezone

    return timezone.now()


def _lock() -> None:
    # All admission checks and inserts share this transaction-scoped lock.
    # SQLite (local development without Postgres) already serializes writers.
    if connection.vendor == "postgresql":
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(%s)", [ADVISORY_LOCK])


def _insert_event(kind: str, outcome: str, reason: str, now: datetime) -> None:
    VoiceEvent.objects.filter(created_at__lt=now - EVENT_RETENTION).delete()
    VoiceEvent.objects.create(kind=kind, outcome=outcome, reason=reason, created_at=now)


def reserve_voice(resident: str, kind: str) -> uuid.UUID:
    limits = VOICE_LIMITS[kind]
    rejection: VoiceLimitError | None = None
    with transaction.atomic():
        _lock()
        now = _now()
        VoiceUsage.objects.filter(created_at__lt=now - DAY, lease_until__lt=now).delete()
        rows = list(VoiceUsage.objects.filter(kind=kind).values_list("resident", "created_at", "lease_until"))
        recent = [r for r in rows if r[1] > now - DAY]
        own = [r for r in recent if r[0] == resident]
        active = [r for r in rows if r[2] > now]
        own_active = [r for r in active if r[0] == resident]

        def until(dates: list[datetime], count: int) -> datetime:
            return sorted(dates)[len(dates) - count]

        waits: list[datetime] = []
        reasons: list[str] = []
        # Pilot-wide reasons are listed first so operators see shared exhaustion.
        if len(recent) >= limits["global"]:
            reasons.append("pilot_daily")
            waits.append(until([r[1] + DAY for r in recent], limits["global"]))
        if len(active) >= limits["concurrent"]:
            reasons.append("pilot_concurrent")
            waits.append(until([r[2] for r in active], limits["concurrent"]))
        if len(own) >= limits["resident"]:
            reasons.append("resident_daily")
            waits.append(until([r[1] + DAY for r in own], limits["resident"]))
        if own_active:
            reasons.append("resident_active")
            waits.append(max(r[2] for r in own_active))
        if waits:
            # Record the anonymous rejection in the same serialized transaction.
            _insert_event(kind, "local_limit", reasons[0], now)
            seconds = math.ceil((max(waits) - now).total_seconds())
            rejection = VoiceLimitError(max(1, seconds), reasons[0])
        else:
            usage = VoiceUsage.objects.create(
                resident=resident, kind=kind, created_at=now,
                lease_until=now + timedelta(seconds=limits["leaseSeconds"]),
            )
    if rejection:
        raise rejection
    return usage.id


def release_voice_request(usage_id) -> None:
    """End an extract lease early. Daily usage is deliberately retained."""
    VoiceUsage.objects.filter(id=usage_id, kind="extract").update(lease_until=_now())


def provider_failure_reason(error: BaseException | None, status: int | None = None) -> str:
    if status == 429 or getattr(error, "status", None) == 429 or getattr(error, "status_code", None) == 429:
        return "provider_rate_limited"
    names = {type(error).__name__} if error is not None else set()
    cause = getattr(error, "__cause__", None)
    if cause is not None:
        names.add(type(cause).__name__)
    # Wrapped errors (AIUnavailable, ProviderError) carry the original type name as their message.
    if error is not None and error.args and isinstance(error.args[0], str):
        names.add(error.args[0])
    if names & {"TimeoutError", "APITimeoutError", "TimeoutException", "ReadTimeout", "ConnectTimeout",
                "WriteTimeout", "PoolTimeout", "Timeout"}:
        return "provider_timeout"
    return "provider_error"


def record_provider_failure(kind: str, reason: str) -> None:
    """Best-effort: a monitoring write must never change what the resident sees."""
    with transaction.atomic():
        _insert_event(kind, "provider_failure", reason, _now())
