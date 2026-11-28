import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";

export type VoiceOperation = "session" | "extract";
export class VoiceLimitError extends Error {
  constructor(public retryAfter: number) {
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
    const until = (dates: Date[], count: number) => dates.sort((a, b) => +a - +b)[dates.length - count]!.getTime();
    if (recent.length >= limits.global) waits.push(until(recent.map(r => new Date(+r.created_at + 86400000)), limits.global));
    if (own.length >= limits.resident) waits.push(until(own.map(r => new Date(+r.created_at + 86400000)), limits.resident));
    if (active.length >= limits.concurrent) waits.push(until(active.map(r => r.lease_until), limits.concurrent));
    if (ownActive.length) waits.push(Math.max(...ownActive.map(r => +r.lease_until)));
    if (waits.length) throw new VoiceLimitError(Math.max(1, Math.ceil((Math.max(...waits) - +now) / 1000)));
    const id = randomUUID();
    await client.query("INSERT INTO voice_usage (id, resident, kind, created_at, lease_until) VALUES ($1,$2,$3,$4,$5)",
      [id, resident, kind, now, new Date(+now + limits.leaseSeconds * 1000)]);
    await client.query("COMMIT");
    return id;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

export async function releaseVoiceRequest(id: string, database = pool) {
  // Daily usage is deliberately retained, including failed or cancelled work.
  await database.query("UPDATE voice_usage SET lease_until = clock_timestamp() WHERE id = $1 AND kind = 'extract'", [id]);
}
