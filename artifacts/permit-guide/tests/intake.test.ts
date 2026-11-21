import { describe, expect, it, vi } from "vitest";
import { EMPTY_DRAFT, SAMPLE, localError, missingFields, isRequired, isVisible } from "../src/lib/intake";
import { restoreDraft } from "../src/lib/saved-draft";

describe("draft completeness is independent of AI", () => {
  it("lists missing fields but excludes optional location and hidden contractor", () => {
    expect(missingFields(EMPTY_DRAFT)).toHaveLength(11);
    expect(missingFields(SAMPLE)).toEqual([]);
    expect(isRequired("specificLocation", SAMPLE)).toBe(false);
    expect(isVisible("contractor", SAMPLE)).toBe(false);
    expect(missingFields({ ...SAMPLE, applicantRole: "Contractor" })).toContain("contractor");
    expect(missingFields({ ...SAMPLE, applicantRole: "Other" })).toContain("contractor");
  });
  it.each(["2027-02-30", "2027-13-01", "junk", "02/04/2027", "2027-2-04"])("rejects invalid date %s", (startDate) => {
    expect(localError("startDate", { ...SAMPLE, startDate })).not.toBeNull();
  });
  it("checks contradictions in either direction, equality and past dates", () => {
    const d = { ...SAMPLE, startDate: "2099-06-10", endDate: "2099-06-09" };
    expect(localError("startDate", d)).toMatch(/after/);
    expect(localError("endDate", d)).toMatch(/before/);
    expect(localError("endDate", { ...d, endDate: d.startDate })).toBeNull();
    expect(localError("startDate", { ...d, startDate: "2020-01-01" })).toMatch(/future/);
  });
  it.each(["555-1212", "abcdefghijk", "1234567890123456"])("rejects bad phone %s", (phone) => {
    expect(localError("phone", { ...SAMPLE, phone })).not.toBeNull();
  });
  it("rejects unknown choices and invalid email", () => {
    expect(localError("permitType", { ...SAMPLE, permitType: "Approved" })).not.toBeNull();
    expect(localError("email", { ...SAMPLE, email: "bad@" })).not.toBeNull();
  });
});

describe("safe saved draft restoration", () => {
  it("retains matching county selections and discards stale or malformed selections", () => {
    const location = { value: SAMPLE.address, checkedAt: "2026-11-20T12:00:00Z",
      record: { address: SAMPLE.address, municipality: "CITY OF PITTSBURGH", parcelId: "demo" } };
    const restore = (selection: unknown) => restoreDraft(JSON.stringify({ draft: SAMPLE, location: selection }));
    expect(restore(location).location).toEqual(location);
    expect(restore({ ...location, value: "different address" }).location).toBeNull();
    expect(restore({ ...location, checkedAt: "invalid" }).location).toBeNull();
    expect(restore({ ...location, record: {} }).location).toBeNull();
  });
  it("preserves a completed receipt after work dates pass but still flags active drafts", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2027-01-10T12:00:00Z"));
      const draft = { ...SAMPLE, startDate: "2027-02-01", endDate: "2027-02-03" };
      const saved = JSON.stringify({ draft, step: 4, ack: true, doneAt: new Date().toISOString() });
      expect(missingFields(draft)).toEqual([]);
      vi.setSystemTime(new Date("2027-03-01T12:00:00Z"));
      const restored = restoreDraft(saved);
      expect(restored.doneAt).toBe("2027-01-10T12:00:00.000Z");
      expect(restoreDraft(JSON.stringify(restored)).doneAt).toBe(restored.doneAt);
      expect(missingFields(draft)).toContain("startDate");
    } finally { vi.useRealTimers(); }
  });
  it.each([null, "null", "{", "[]", "42"])("recovers from %s", (raw) => {
    expect(restoreDraft(raw).draft).toEqual(EMPTY_DRAFT);
    expect(restoreDraft(raw).step).toBe(0);
  });
  it.each(["bogus", 1.5, null, {}])("rejects malformed step %j", (step) => {
    expect(restoreDraft(JSON.stringify({ step })).step).toBe(0);
  });
  it("keeps partial answers, clamps steps and ignores unknown/nonstring fields", () => {
    const r = restoreDraft(JSON.stringify({ draft: { description: "My work", phone: 412, surprise: "x" }, step: 99, ack: "yes", doneAt: "garbage" }));
    expect(r.draft.description).toBe("My work");
    expect(r.draft.phone).toBe("");
    expect(r.draft).not.toHaveProperty("surprise");
    expect(r.step).toBe(4);
    expect(r.ack).toBe(false);
    expect(r.doneAt).toBeNull();
  });
  it("restores only a genuinely complete acknowledged receipt", () => {
    const valid = { draft: SAMPLE, step: 4, ack: true, doneAt: "2026-11-20T12:00:00Z" };
    expect(restoreDraft(JSON.stringify(valid)).doneAt).toBe(valid.doneAt);
    expect(restoreDraft(JSON.stringify({ ...valid, draft: EMPTY_DRAFT })).doneAt).toBeNull();
    expect(restoreDraft(JSON.stringify({ ...valid, ack: false })).doneAt).toBeNull();
  });
});
