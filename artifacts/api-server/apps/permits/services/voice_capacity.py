"""
Aggregate, read-only voice capacity for pilot operators. Never selects the
resident column, so no account identifiers can leak into the response.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta

from django.db.models import Q

from apps.permits.models import VoiceEvent, VoiceUsage
from apps.permits.services.voice_budget import VOICE_LIMITS, _now
from apps.permits.utils import iso

# "Low" when a fifth or less of the rolling pilot total remains.
LOW_CAPACITY_SHARE = 0.2
LOCAL_REASONS = ("pilot_daily", "pilot_concurrent", "resident_daily", "resident_active")
PROVIDER_REASONS = ("provider_rate_limited", "provider_error", "provider_timeout")
DAY = timedelta(days=1)
HOUR = timedelta(hours=1)


def voice_capacity() -> dict:
    now = _now()
    usage = list(
        VoiceUsage.objects.filter(Q(created_at__gt=now - DAY) | Q(lease_until__gt=now))
        .values_list("kind", "created_at", "lease_until")
    )
    events = list(
        VoiceEvent.objects.filter(created_at__gt=now - DAY).values_list("kind", "outcome", "reason", "created_at")
    )
    epoch_ms = math.floor(now.timestamp() * 1000)
    hour_floor = datetime.fromtimestamp((epoch_ms // 3_600_000) * 3600, tz=now.tzinfo)

    operations = []
    for kind, limits in VOICE_LIMITS.items():
        rows = [r for r in usage if r[0] == kind]
        recent = sorted(r[1] for r in rows if r[1] > now - DAY)
        active = sorted(r[2] for r in rows if r[2] > now)
        used = len(recent)
        available = max(0, limits["global"] - used)
        daily_index = 0 if available > 0 else used - limits["global"]
        next_daily = recent[daily_index] + DAY if used else None
        concurrent_available = max(0, limits["concurrent"] - len(active))
        concurrent_index = 0 if concurrent_available > 0 else len(active) - limits["concurrent"]
        next_concurrent = active[concurrent_index] if active else None

        own = [e for e in events if e[0] == kind]

        def tally(outcome: str, keys: tuple[str, ...], since: datetime) -> dict[str, int]:
            counts = dict.fromkeys(keys, 0)
            for _, o, reason, at in own:
                if o == outcome and at > since and reason in counts:
                    counts[reason] += 1
            return counts

        def last(outcome: str) -> str | None:
            times = [e[3] for e in own if e[1] == outcome]
            return iso(max(times)) if times else None

        hourly = []
        for i in range(24):
            start = hour_floor - (23 - i) * HOUR
            end = start + HOUR
            hourly.append({
                "hourStart": iso(start),
                "used": sum(1 for t in recent if start <= t < end),
                "localLimits": sum(1 for e in own if e[1] == "local_limit" and start <= e[3] < end),
                "providerFailures": sum(1 for e in own if e[1] == "provider_failure" and start <= e[3] < end),
            })
        if available == 0:
            status = "exhausted"
        elif available <= math.ceil(limits["global"] * LOW_CAPACITY_SHARE):
            status = "low"
        elif concurrent_available == 0:
            status = "busy"
        else:
            status = "available"
        operations.append({
            "kind": kind,
            "status": status,
            "limits": {
                "pilotDaily": limits["global"], "residentDaily": limits["resident"],
                "concurrent": limits["concurrent"], "reservationSeconds": limits["leaseSeconds"],
            },
            "usedLast24h": used,
            "availableLast24h": available,
            "activeReservations": len(active),
            "concurrentAvailable": concurrent_available,
            "nextDailyRecoveryAt": iso(next_daily),
            "nextConcurrentRecoveryAt": iso(next_concurrent),
            "localLimits": {
                "last24h": tally("local_limit", LOCAL_REASONS, now - DAY),
                "lastHour": tally("local_limit", LOCAL_REASONS, now - HOUR),
                "lastAt": last("local_limit"),
            },
            "providerFailures": {
                "last24h": tally("provider_failure", PROVIDER_REASONS, now - DAY),
                "lastHour": tally("provider_failure", PROVIDER_REASONS, now - HOUR),
                "lastAt": last("provider_failure"),
            },
            "hourly": hourly,
        })
    return {"generatedAt": iso(now), "lowCapacityShare": LOW_CAPACITY_SHARE, "operations": operations}
