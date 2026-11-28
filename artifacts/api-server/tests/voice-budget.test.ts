import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import type { Response } from "express";
import { pool } from "@workspace/db";
import { reserveVoice, releaseVoiceRequest, VoiceLimitError } from "../src/lib/voice-budget";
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
});
after(async () => {
  await pool.query(`DROP SCHEMA ${schema} CASCADE`);
  await pool.end();
});
const reset = () => pool.query("TRUNCATE voice_usage");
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
