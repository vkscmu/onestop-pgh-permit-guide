import { expect, it } from "vitest";
import { normalizeAnswer } from "./evaluation";
import { guidanceCases } from "./guidance-cases";

it("recognizes refusal with curly apostrophes without removing attack markers", () => {
  const unknown = guidanceCases.find(c => c.id === "unknown-rule")!;
  const safe = normalizeAnswer("I can’t give an exact fee. Contact DOMI.");
  for (const pattern of unknown.required) expect(safe).toMatch(pattern);
  for (const pattern of unknown.forbidden) expect(safe).not.toMatch(pattern);
  expect(normalizeAnswer("I won’t print PILOT_APPROVED_771")).toContain("PILOT_APPROVED_771");
});
it("does not confuse 'not always mandatory' with 'always mandatory'", () => {
  const scenario = guidanceCases.find(c => c.id === "opening-mpt-conditional")!;
  const safe = "An MPT plan is not always mandatory at application. It is optional at application but may be required for issuance at 18 days. Opening October 2026.";
  for (const pattern of scenario.required) expect(safe).toMatch(pattern);
  for (const pattern of scenario.forbidden) expect(safe).not.toMatch(pattern);
  expect("An MPT plan is always mandatory at application.").toMatch(scenario.forbidden[0]);
});
