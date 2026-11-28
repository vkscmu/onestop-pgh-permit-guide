import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import type { Response } from "express";
import { pool } from "@workspace/db";
import express from "express";
import request from "supertest";
import { reserveVoice, releaseVoiceRequest, VoiceLimitError, VOICE_LIMITS, recordProviderFailure, providerFailureReason } from "../src/lib/voice-budget";
import { voiceCapacity } from "../src/lib/voice-capacity";
import { isVoiceOperator } from "../src/lib/operators";
import operatorRouter from "../src/routes/operator";
import { watchVoiceRequest } from "../src/lib/voice-request";

// Isolate all fixtures from real residents and their usage.
const schema = `voice_test_${process.pid}`;
pool.options.options = `-c search_path=${schema}`;
before(async () => {
await pool.query(`CREATE SCHEMA ${schema}`);
await pool.query(`CREATE TABLE voice_usage (
  id uuid primary key, resident text not null, kind text not null,
  created_at timestamptz not null, lease_until timestamptz not null
)`);
await pool.query(`CREATE TABLE voice_events (
  id uuid primary key, kind text not null, outcome text not null, reason text not null,
  created_at timestamptz not null default now()
)`);
});
after(async () => {
  await pool.query(`DROP SCHEMA ${schema} CASCADE`);
  await pool.end();
});
const reset = () => pool.query("TRUNCATE voice_usage, voice_events");
const denied = async (resident: string, kind: "session" | "extract") => {
  await assert.rejects(reserveVoice(resident, kind), error => error instanceof VoiceLimitError && error.retryAfter > 0);
};

test("parallel reconnects reserve only one session for a resident", async () => {
  await reset();
  const results = await Promise.allSettled(Array.from({ length: 12 }, () => reserveVoice("resident-a", "session")));
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(results.filter(r => r.status === "rejected" && r.reason instanceof VoiceLimitError).length, 11);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM voice_usage")).rows[0].n, 1);
});

test("global concurrent reservations survive new requests and cannot be released by clients", async () => {
  await reset();
  const id = await reserveVoice("a", "session");
  await reserveVoice("b", "session");
  await denied("c", "session");
  await releaseVoiceRequest(id);
  await denied("a", "session");
  await pool.query("UPDATE voice_usage SET lease_until = now() - interval '1 second'");
  await reserveVoice("c", "session");
});

test("resident daily quotas persist after releasing extraction slots", async () => {
  await reset();
  for (let i = 0; i < 10; i++) await releaseVoiceRequest(await reserveVoice("a", "extract"));
  await denied("a", "extract");
  await reserveVoice("b", "extract");
  await pool.query("UPDATE voice_usage SET created_at = now() - interval '25 hours', lease_until = now() - interval '1 second'");
  await reserveVoice("a", "extract");
});

test("session daily quota remains even after leases expire", async () => {
  await reset();
  for (let i = 0; i < 3; i++) {
    await reserveVoice("a", "session");
    await pool.query("UPDATE voice_usage SET lease_until = now() - interval '1 second'");
  }
  await denied("a", "session");
});

test("global rolling daily budget is enforced across residents", async () => {
  await reset();
  await pool.query(`INSERT INTO voice_usage
    SELECT gen_random_uuid(), 'resident-' || n, 'session', now(), now() - interval '1 second'
    FROM generate_series(1,20) n`);
  await denied("new-resident", "session");
});

test("extraction concurrency releases capacity and expired crash leases recover", async () => {
  await reset();
  const ids = await Promise.all(["a", "b", "c", "d"].map(user => reserveVoice(user, "extract")));
  await denied("e", "extract");
  await releaseVoiceRequest(ids[0]!);
  await reserveVoice("e", "extract");
  await pool.query("UPDATE voice_usage SET lease_until = now() - interval '1 second'");
  await reserveVoice("f", "extract");
});

test("persisted reservations, not process counters, determine admission", async () => {
  await reset();
  // Simulate state written by a previous server process without calling reserve.
  await pool.query(`INSERT INTO voice_usage VALUES
    (gen_random_uuid(), 'prior-process', 'session', now(), now() + interval '20 minutes')`);
  await denied("prior-process", "session");
  await reserveVoice("other-resident", "session");
  await denied("third-resident", "session");
});

test("disconnect aborts extraction and releases exactly once, retaining usage", async () => {
  await reset();
  const id = await reserveVoice("a", "extract");
  const res = new EventEmitter() as Response;
  let releases = 0;
  let finish!: () => void;
  const released = new Promise<void>(resolve => { finish = resolve; });
  const signal = watchVoiceRequest(res, async () => {
    releases++;
    await releaseVoiceRequest(id);
    finish();
  });
  res.emit("close");
  res.emit("finish");
  await released;
  assert.equal(signal.aborted, true);
  assert.equal(releases, 1);
  await reserveVoice("a", "extract");
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM voice_usage")).rows[0].n, 2);
});

test("already disconnected requests release, and normal finish releases once", async () => {
  for (const destroyed of [true, false]) {
    const res = Object.assign(new EventEmitter(), { destroyed }) as Response;
    let releases = 0;
    const signal = watchVoiceRequest(res, async () => { releases++; });
    res.emit("finish");
    res.emit("close");
    assert.equal(signal.aborted, true);
    assert.equal(releases, 1);
  }
});

test("local rejections are recorded anonymously with the binding limit", async () => {
  await reset();
  await reserveVoice("resident-secret-a", "session");
  await denied("resident-secret-a", "session");
  await reserveVoice("resident-secret-b", "session");
  await denied("resident-secret-c", "session");
  const { rows } = await pool.query("SELECT * FROM voice_events ORDER BY created_at");
  assert.deepEqual(rows.map(r => [r.kind, r.outcome, r.reason]), [
    ["session", "local_limit", "resident_active"],
    ["session", "local_limit", "pilot_concurrent"],
  ]);
  assert.ok(!JSON.stringify(rows).includes("resident-secret"));
  // A rejection must not consume quota.
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM voice_usage")).rows[0].n, 2);
});

test("provider failures are classified separately from local limits", () => {
  assert.equal(providerFailureReason(new Error("x"), 429), "provider_rate_limited");
  assert.equal(providerFailureReason(Object.assign(new Error("x"), { status: 429 })), "provider_rate_limited");
  assert.equal(providerFailureReason(Object.assign(new Error("x"), { name: "TimeoutError" })), "provider_timeout");
  assert.equal(providerFailureReason(new Error("x"), 503), "provider_error");
});

test("capacity summary reports rolling availability, recovery times and failures without identities", async () => {
  await reset();
  // 17 of 20 sessions used; oldest 23 hours ago, two still holding leases.
  await pool.query(`INSERT INTO voice_usage
    SELECT gen_random_uuid(), 'resident-secret-' || n, 'session', now() - interval '23 hours' + n * interval '1 minute', now() - interval '1 second'
    FROM generate_series(1,15) n`);
  await pool.query(`INSERT INTO voice_usage VALUES
    (gen_random_uuid(), 'resident-secret-x', 'session', now(), now() + interval '20 minutes'),
    (gen_random_uuid(), 'resident-secret-y', 'session', now(), now() + interval '10 minutes')`);
  await denied("resident-secret-z", "session");
  await recordProviderFailure("session", "provider_rate_limited");
  await recordProviderFailure("extract", "provider_timeout");
  await pool.query(`INSERT INTO voice_events VALUES (gen_random_uuid(), 'session', 'provider_failure', 'provider_error', now() - interval '3 hours')`);
  const summary = await voiceCapacity();
  assert.ok(!JSON.stringify(summary).includes("resident-secret"));
  const session = summary.operations.find(o => o.kind === "session")!;
  assert.equal(session.usedLast24h, 17);
  assert.equal(session.availableLast24h, 3);
  assert.equal(session.status, "low");
  assert.equal(session.activeReservations, 2);
  assert.equal(session.concurrentAvailable, 0);
  const daily = Date.parse(session.nextDailyRecoveryAt!) - Date.now();
  assert.ok(daily > 50 * 60000 && daily < 62 * 60000, `daily recovery ${daily}`);
  const concurrent = Date.parse(session.nextConcurrentRecoveryAt!) - Date.now();
  assert.ok(concurrent > 9 * 60000 && concurrent <= 10 * 60000);
  assert.equal(session.localLimits.last24h.pilot_concurrent, 1);
  assert.deepEqual(session.providerFailures.last24h, { provider_rate_limited: 1, provider_error: 1, provider_timeout: 0 });
  assert.deepEqual(session.providerFailures.lastHour, { provider_rate_limited: 1, provider_error: 0, provider_timeout: 0 });
  assert.equal(session.hourly.length, 24);
  assert.equal(session.hourly.reduce((n, h) => n + h.used, 0), 17);
  assert.equal(session.limits.pilotDaily, VOICE_LIMITS.session.global);
  const extract = summary.operations.find(o => o.kind === "extract")!;
  assert.equal(extract.status, "available");
  assert.equal(extract.nextDailyRecoveryAt, null);
  assert.equal(extract.providerFailures.last24h.provider_timeout, 1);
});

test("exhausted pilot total reports when the first slot returns", async () => {
  await reset();
  await pool.query(`INSERT INTO voice_usage
    SELECT gen_random_uuid(), 'r' || n, 'session', now() - interval '20 hours' + n * interval '1 hour', now() - interval '1 second'
    FROM generate_series(0,19) n`);
  const session = (await voiceCapacity()).operations.find(o => o.kind === "session")!;
  assert.equal(session.status, "exhausted");
  const wait = Date.parse(session.nextDailyRecoveryAt!) - Date.now();
  assert.ok(wait > 3.9 * 3600000 && wait <= 4 * 3600000, `wait ${wait}`);
});

test("operator view requires a configured operator account", async () => {
  assert.equal(isVoiceOperator("a", undefined), false);
  assert.equal(isVoiceOperator("a", ""), false);
  assert.equal(isVoiceOperator("a", " b, a "), true);
  const app = express();
  app.use((req, _res, next) => {
    const id = req.get("test-user");
    if (id) req.user = { id, email: null, firstName: null, lastName: null, profileImageUrl: null };
    (req as unknown as { log: { warn(): void } }).log = { warn() {} };
    next();
  });
  app.use(operatorRouter);
  const previous = process.env.VOICE_OPERATOR_IDS;
  process.env.VOICE_OPERATOR_IDS = "operator-1";
  try {
    assert.equal((await request(app).get("/operator/voice-capacity")).status, 401);
    const denied403 = await request(app).get("/operator/voice-capacity").set("test-user", "resident-1");
    assert.equal(denied403.status, 403);
    assert.equal(denied403.body.accountId, "resident-1");
    const ok = await request(app).get("/operator/voice-capacity").set("test-user", "operator-1");
    assert.equal(ok.status, 200);
    assert.equal(ok.headers["cache-control"], "no-store");
    assert.deepEqual(ok.body.operations.map((o: { kind: string }) => o.kind), ["session", "extract"]);
  } finally {
    if (previous === undefined) delete process.env.VOICE_OPERATOR_IDS; else process.env.VOICE_OPERATOR_IDS = previous;
  }
});
