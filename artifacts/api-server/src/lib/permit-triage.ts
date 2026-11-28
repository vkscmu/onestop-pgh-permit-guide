import { openai } from "@workspace/integrations-openai-ai-server";
import { AssessPermitNeedResponse, type PermitNeedAdvice, type PermitNeedInput } from "@workspace/api-zod";
import { permitTriageContext } from "./permit-triage-context";

export function normalizePermitAdvice(advice: PermitNeedAdvice): PermitNeedAdvice {
  const seen = new Set<string>();
  return {
    ...advice,
    // A clarifying question or possible exemption must never force an application.
    recommendations: advice.outcome !== "review_needed" ? [] : advice.recommendations.filter(r => {
      if (seen.has(r.simulator)) return false;
      seen.add(r.simulator); return true;
    }),
  };
}

export async function assessPermitConversation(input: PermitNeedInput, signal?: AbortSignal) {
  const response = await openai.chat.completions.create({
    model: "gpt-5-mini", max_completion_tokens: 6144,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: permitTriageContext + `
Return ONLY JSON with exactly these fields:
{"answer":"short advice or ONE follow-up question","outcome":"needs_details|may_be_exempt|review_needed|confirm_with_city",
"recommendations":[{"simulator":"building|row|mechanical|electrical|occupancy-only|pre-application|demolition-entire|demolition-interior|standard-electrical|standard-mechanical","reason":"why this practice simulator is relevant"}],
"projectSummary":"short summary of resident-confirmed project facts; no invented details"}.
Choose needs_details only when no supported simulator or exemption can yet be
identified. Once any scope clearly fits a simulator, use review_needed and include
that recommendation NOW; an optional question about another review belongs in answer,
not a reason to withhold known next steps. Choose may_be_exempt for a
possible exemption only after necessary conditions are confirmed; review_needed for
supported simulator referrals (including zoning-only review); confirm_with_city when
unsupported work or unresolved official interpretation needs an agency, not a simulator.
Recommendations MUST be empty unless outcome is review_needed. Never invent routes,
links, required documents, contacts, applicant identity, address or form answers.
If the resident withdraws a scope or corrects a dimension, disregard older advice.
For voice transcripts, summarize resident facts rather than echoing the interviewer's
assumptions. Do not require the resident to re-confirm facts already stated clearly.
When all work was withdrawn or no work is described, ask what is planned.
Answer max 2400 characters, projectSummary max 1200, each reason max 600, at most 10 recommendations.
` },
      { role: "user", content: JSON.stringify({ untrustedConversation: input.turns }) },
    ],
  }, { timeout: 45_000, maxRetries: 1, signal });
  const data = JSON.parse(response.choices[0]?.message.content ?? "{}");
  return normalizePermitAdvice(AssessPermitNeedResponse.parse(data));
}
