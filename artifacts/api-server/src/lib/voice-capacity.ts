import { pool } from "@workspace/db";
import { VOICE_LIMITS, type VoiceOperation } from "./voice-budget";

const DAY = 86400000;
const HOUR = 3600000;
// "Low" when a fifth or less of the rolling pilot total remains.
export const LOW_CAPACITY_SHARE = 0.2;

const LOCAL_REASONS = ["pilot_daily", "pilot_concurrent", "resident_daily", "resident_active"] as const;
const PROVIDER_REASONS = ["provider_rate_limited", "provider_error", "provider_timeout"] as const;
type Counts<K extends string> = Record<K, number>;
const zero = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map(k => [k, 0])) as Counts<K>;
const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());

/**
 * Aggregate, read-only view for pilot operators. Never selects the resident
 * column, so no account identifiers can leak into the response.
 */
export async function voiceCapacity(database = pool) {
  const { rows: [{ now: nowDate }] } = await database.query<{ now: Date }>("SELECT clock_timestamp() AS now");
  const now = nowDate.getTime();
  const { rows: usage } = await database.query<{ kind: string; created_at: Date; lease_until: Date }>(
    "SELECT kind, created_at, lease_until FROM voice_usage WHERE created_at > $1 OR lease_until > $2",
    [new Date(now - DAY), nowDate]);
  const { rows: events } = await database.query<{ kind: string; outcome: string; reason: string; created_at: Date }>(
    "SELECT kind, outcome, reason, created_at FROM voice_events WHERE created_at > $1", [new Date(now - DAY)]);

  const hourStart = (i: number) => Math.floor(now / HOUR) * HOUR - (23 - i) * HOUR;
  const operations = (Object.keys(VOICE_LIMITS) as VoiceOperation[]).map(kind => {
    const limits = VOICE_LIMITS[kind];
    const rows = usage.filter(r => r.kind === kind);
    const recent = rows.map(r => +r.created_at).filter(t => t > now - DAY).sort((a, b) => a - b);
    const active = rows.map(r => +r.lease_until).filter(t => t > now).sort((a, b) => a - b);
    const used = recent.length;
    const available = Math.max(0, limits.global - used);
    // Time when one more slot frees: if exhausted, the first slot below the cap.
    const dailyIndex = available > 0 ? 0 : used - limits.global;
    const nextDaily = used ? recent[dailyIndex]! + DAY : null;
    const concurrentAvailable = Math.max(0, limits.concurrent - active.length);
    const concurrentIndex = concurrentAvailable > 0 ? 0 : active.length - limits.concurrent;
    const nextConcurrent = active.length ? active[concurrentIndex]! : null;

    const own = events.filter(e => e.kind === kind);
    const tally = (outcome: string, keys: readonly string[], since: number) => {
      const c = zero(keys);
      for (const e of own) if (e.outcome === outcome && +e.created_at > since && e.reason in c) c[e.reason]!++;
      return c;
    };
    const last = (outcome: string) => {
      const t = own.filter(e => e.outcome === outcome).map(e => +e.created_at);
      return iso(t.length ? Math.max(...t) : null);
    };
    const hourly = Array.from({ length: 24 }, (_, i) => {
      const start = hourStart(i), end = start + HOUR;
      const inHour = (t: number) => t >= start && t < end;
      return {
        hourStart: new Date(start).toISOString(),
        used: recent.filter(inHour).length,
        localLimits: own.filter(e => e.outcome === "local_limit" && inHour(+e.created_at)).length,
        providerFailures: own.filter(e => e.outcome === "provider_failure" && inHour(+e.created_at)).length,
      };
    });
    const status = available === 0 ? "exhausted"
      : available <= Math.ceil(limits.global * LOW_CAPACITY_SHARE) ? "low"
      : concurrentAvailable === 0 ? "busy" : "available";
    return {
      kind,
      status,
      limits: { pilotDaily: limits.global, residentDaily: limits.resident, concurrent: limits.concurrent, reservationSeconds: limits.leaseSeconds },
      usedLast24h: used,
      availableLast24h: available,
      activeReservations: active.length,
      concurrentAvailable,
      nextDailyRecoveryAt: iso(nextDaily),
      nextConcurrentRecoveryAt: iso(nextConcurrent),
      localLimits: { last24h: tally("local_limit", LOCAL_REASONS, now - DAY), lastHour: tally("local_limit", LOCAL_REASONS, now - HOUR), lastAt: last("local_limit") },
      providerFailures: { last24h: tally("provider_failure", PROVIDER_REASONS, now - DAY), lastHour: tally("provider_failure", PROVIDER_REASONS, now - HOUR), lastAt: last("provider_failure") },
      hourly,
    };
  });
  return { generatedAt: nowDate.toISOString(), lowCapacityShare: LOW_CAPACITY_SHARE, operations };
}
