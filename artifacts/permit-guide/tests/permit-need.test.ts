import { describe, expect, it } from "vitest";
import { currentAdvice, isPinned, isTurns, reviewBlocker, type NeedTurn } from "@/lib/permit-need";

const t = (id: string, role: "user" | "assistant", content = "x"): NeedTurn => ({ id, role, content, source: "typed" });
const advice = { answer: "a", outcome: "review_needed" as const, recommendations: [{ simulator: "building" as const, reason: "r" }], projectSummary: "s" };

describe("permit need helpers", () => {
  it("drops advice once new facts arrive", () => {
    const turns = [t("1", "user"), t("2", "assistant")];
    const pinned = { advice, throughId: "2", count: 2 };
    expect(currentAdvice(pinned, turns)).toEqual(advice);
    expect(currentAdvice(pinned, [...turns, t("3", "user")])).toBeNull();
  });
  it("rejects malformed restored state", () => {
    expect(isTurns([{ id: 1 }])).toBe(false);
    expect(isPinned({ advice: { ...advice, outcome: "approved" }, throughId: "x", count: 1 })).toBe(false);
    expect(isPinned({ advice: { ...advice, outcome: "toString" }, throughId: "x", count: 1 })).toBe(false);
    expect(isPinned({ advice: { ...advice, recommendations: [{ simulator: "zoning", reason: "r" }] }, throughId: "x", count: 1 })).toBe(false);
  });
  it("refuses to silently trim long conversations", () => {
    expect(reviewBlocker(Array.from({ length: 31 }, (_, i) => t(String(i), i % 2 ? "assistant" : "user")))).toMatch(/up to 30/);
    expect(reviewBlocker([t("a", "assistant")])).toMatch(/Describe/);
    expect(reviewBlocker([t("a", "user")])).toBe("");
  });
});
