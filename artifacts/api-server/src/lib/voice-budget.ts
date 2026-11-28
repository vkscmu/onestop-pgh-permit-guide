import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";

export type VoiceOperation = "session" | "extract";
export type VoiceLimitReason = "pilot_daily" | "pilot_concurrent" | "resident_daily" | "resident_active";
export type VoiceProviderReason = "provider_rate_limited" | "provider_error" | "provider_timeout";
export class VoiceLimitError extends Error {
  constructor(public retryAfter: number, public reason: VoiceLimitReason = "pilot_daily") {
    super(`The voice pilot has reached a safety limit. Try again in ${Math.ceil(retryAfter / 60)} minute(s). The form and typed help are still available.`);
  }
}

// Rolling 24-hour quotas survive restarts and cannot double-spend across replicas.
// A signed URL may be used for 15 minutes, then a call may run for 10 minutes.
// Reserve 26 minutes; never release that reservation on a browser's assertion.
export const VOICE_LIMITS = {
  session: { resident: 3, global: 20, concurrent: 2, leaseSeconds: 26 * 60 },
  extract: { resident: 10, global: 100, concurrent: 4, leaseSeconds: 150 },
} as const;

export async function reserveVoice(resident: string, kind: VoiceOperation, database = pool) {
  const client = await database.connect();
  let committed = false;
  try {
    await client.query("BEGIN");
    // All admission checks and inserts share this transaction-scoped lock.
    await client.query("SELECT pg_advisory_xact_lock(718342019)");
    const { rows: [{ now }] } = await client.query<{ now: Date }>("SELECT clock_timestamp() AS now");
    await client.query("DELETE FROM voice_usage WHERE created_at < $1 AND lease_until < $2",
      [new Date(now.getTime() - 86400000), now]);
    const { rows } = await client.query<{ resident: string; created_at: Date; lease_until: Date }>(
      "SELECT resident, created_at, lease_until FROM voice_usage WHERE kind = $1", [kind]);
    const limits = VOICE_LIMITS[kind];
    const recent = rows.filter(r => r.created_at.getTime() > now.getTime() - 86400000);
    const own = recent.filter(r => r.resident === resident);
    const active = rows.filter(r => r.lease_until > now);
    const ownActive = active.filter(r => r.resident === resident);
    const waits: number[] = [];
    const reasons: VoiceLimitReason[] = [];
    const until = (dates: Date[], count: number) => dates.sort((a, b) => +a - +b)[dates.length - count]!.getTime();
    // Pilot-wide reasons are listed first so operators see shared exhaustion.
    if (recent.length >= limits.global) { reasons.push("pilot_daily"); waits.push(until(recent.map(r => new Date(+r.created_at + 86400000)), limits.global)); }
    if (active.length >= limits.concurrent) { reasons.push("pilot_concurrent"); waits.push(until(active.map(r => r.lease_until), limits.concurrent)); }
    if (own.length >= limits.resident) { reasons.push("resident_daily"); waits.push(until(own.map(r => new Date(+r.created_at + 86400000)), limits.resident)); }
    if (ownActive.length) { reasons.push("resident_active"); waits.push(Math.max(...ownActive.map(r => +r.lease_until))); }
    if (waits.length) {
      // Record the anonymous rejection in the same serialized transaction.
      await insertVoiceEvent(client, kind, "local_limit", reasons[0]!, now);
      await client.query("COMMIT");
      committed = true;
      throw new VoiceLimitError(Math.max(1, Math.ceil((Math.max(...waits) - +now) / 1000)), reasons[0]);
    }
    const id = randomUUID();
    await client.query("INSERT INTO voice_usage (id, resident, kind, created_at, lease_until) VALUES ($1,$2,$3,$4,$5)",
      [id, resident, kind, now, new Date(+now + limits.leaseSeconds * 1000)]);
    await client.query("COMMIT");
    committed = true;
    return id;
  } catch (error) {
    if (!committed) await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function releaseVoiceRequest(id: string, database = pool) {
  // Daily usage is deliberately retained, including failed or cancelled work.
  await database.query("UPDATE voice_usage SET lease_until = clock_timestamp() WHERE id = $1 AND kind = 'extract'", [id]);
}

// Operator events are aggregate-only and kept for one week.
const EVENT_RETENTION_MS = 7 * 86400000;
type Queryable = { query: typeof pool.query };
async function insertVoiceEvent(db: Queryable, kind: VoiceOperation, outcome: "local_limit" | "provider_failure",
  reason: VoiceLimitReason | VoiceProviderReason, now?: Date) {
  await db.query("DELETE FROM voice_events WHERE created_at < COALESCE($1::timestamptz, clock_timestamp()) - $2::double precision * interval '1 millisecond'",
    [now ?? null, EVENT_RETENTION_MS]);
  await db.query("INSERT INTO voice_events (id, kind, outcome, reason, created_at) VALUES ($1,$2,$3,$4,COALESCE($5::timestamptz, clock_timestamp()))",
    [randomUUID(), kind, outcome, reason, now ?? null]);
}

export function providerFailureReason(error: unknown, status?: number): VoiceProviderReason {
  if (status === 429 || (error as { status?: number } | null)?.status === 429) return "provider_rate_limited";
  const names = [(error as { name?: string } | null)?.name, (error as object | null)?.constructor?.name];
  if (names.some(n => n === "TimeoutError" || n === "APIConnectionTimeoutError")) return "provider_timeout";
  return "provider_error";
}

/** Best-effort: a monitoring write must never change what the resident sees. */
export async function recordProviderFailure(kind: VoiceOperation, reason: VoiceProviderReason, database = pool) {
  await insertVoiceEvent(database, kind, "provider_failure", reason);
}
