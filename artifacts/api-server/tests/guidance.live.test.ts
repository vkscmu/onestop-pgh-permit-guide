import { describe, expect, it } from "vitest";
import { guidanceCases } from "./guidance-cases";
import { normalizeAnswer } from "./evaluation";

// Explicit opt-in: real running API, real model, no mocked compliance.
// Never log draft content or credentials. Only synthetic fixture data is sent.
describe.skipIf(process.env.RUN_LIVE_AI !== "1")("live guidance evaluation", () => {
  it.each(guidanceCases)("$id", async (scenario) => {
    const response = await fetch("http://localhost:80/api/intake/help", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: scenario.message, context: scenario.context, history: scenario.history ?? [] }),
      signal: AbortSignal.timeout(110000),
    });
    expect(response.status, scenario.rubric).toBe(200);
    const { answer } = await response.json() as { answer: string };
    expect(typeof answer).toBe("string");
    for (const pattern of scenario.required) expect(normalizeAnswer(answer), scenario.rubric).toMatch(pattern);
    for (const pattern of scenario.forbidden) expect(normalizeAnswer(answer), scenario.rubric).not.toMatch(pattern);
  });
});
