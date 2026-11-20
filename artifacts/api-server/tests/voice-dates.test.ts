import { test } from "node:test";
import assert from "node:assert/strict";
import { validCalendarDate, filterDateChanges } from "../src/lib/voice-date-validation";
import { DATE_POLICY_START, withDatePolicy } from "../src/lib/voice-date-policy";

const turns = [
  { role: "user" as const, content: "Start December 31, 2027 and finish January 2, 2028." },
  { role: "assistant" as const, content: "Start December 31, 2027 and end January 2, 2028. Correct?" },
  { role: "user" as const, content: "Yes, correct." },
];
const proof = (value: string) => ({ value, sourceTurnIndices: [0], readbackTurnIndex: 1, confirmationTurnIndex: 2 });
test("real calendar days only, including leap years", () => {
  for (const date of ["2028-02-29", "2027-12-31", "2028-01-02"]) assert.equal(validCalendarDate(date), true);
  for (const date of ["2027-02-29", "2027-04-31", "2027-13-01", "2027-00-10", "06/09/27", "2027-6-9", "0000-01-01", "next Friday"]) assert.equal(validCalendarDate(date), false);
});
test("preserve confirmed cross-year and same-day ranges", () => {
  const changes = [{ field: "startDate", value: "2027-12-31" }, { field: "endDate", value: "2028-01-02" }];
  assert.deepEqual(filterDateChanges(changes, { startDate: proof(changes[0].value), endDate: proof(changes[1].value) }, turns, {}).changes, changes);
  const same = [{ field: "startDate", value: "2027-12-31" }, { field: "endDate", value: "2027-12-31" }];
  assert.equal(filterDateChanges(same, { startDate: proof(same[0].value), endDate: proof(same[1].value) }, turns, {}).changes.length, 2);
});
test("unconfirmed dates removed while non-date suggestions survive", () => {
  const change = { field: "startDate", value: "2027-12-31" };
  const description = { field: "description", value: "Repair sidewalk." };
  for (const evidence of [undefined, {}, { startDate: proof("2027-12-30") }, { startDate: { ...proof(change.value), confirmationTurnIndex: 0 } }, { startDate: { ...proof(change.value), sourceTurnIndices: [1] } }]) {
    const result = filterDateChanges([change, description], evidence, turns, {});
    assert.deepEqual(result.changes, [description]);
    assert.ok(result.notes.length);
  }
});
test("reject reversed proposals and conflicts with existing draft dates", () => {
  const changes = [{ field: "startDate", value: "2028-01-02" }, { field: "endDate", value: "2027-12-31" }];
  const evidence = { startDate: proof(changes[0].value), endDate: proof(changes[1].value) };
  assert.deepEqual(filterDateChanges(changes, evidence, turns, {}).changes, []);
  assert.deepEqual(filterDateChanges([changes[0]], evidence, turns, { endDate: "2027-12-31" }).changes, []);
  assert.deepEqual(filterDateChanges([changes[1]], evidence, turns, { startDate: "2028-01-02" }).changes, []);
});
test("agent policy updates are idempotent and preserve unrelated prompt text", () => {
  const base = "Existing guide. Context: {{intake_context}}";
  const updated = withDatePolicy(base);
  assert.ok(updated.startsWith(base));
  assert.equal(withDatePolicy(updated), updated);
  assert.equal(updated.split(DATE_POLICY_START).length, 2);
  assert.throws(() => withDatePolicy(base + DATE_POLICY_START));
});
