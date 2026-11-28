"""Permit-need screening: advice and practice-simulator referrals, never an exemption decision."""

from __future__ import annotations

from apps.permits import prompts
from apps.permits.schemas import PermitNeedAdvice, parse
from apps.permits.services import ai
from apps.permits.utils import js_json

TRIAGE_INSTRUCTIONS = """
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
"""


def normalize_permit_advice(advice: dict) -> dict:
    # A clarifying question or possible exemption must never force an application.
    if advice["outcome"] != "review_needed":
        return {**advice, "recommendations": []}
    seen: set[str] = set()
    kept = []
    for r in advice["recommendations"]:
        if r["simulator"] not in seen:
            seen.add(r["simulator"])
            kept.append(r)
    return {**advice, "recommendations": kept}


def assess_permit_conversation(turns: list[dict]) -> dict:
    data = ai.complete_json([
        {"role": "system", "content": prompts.permit_triage_context() + TRIAGE_INSTRUCTIONS},
        {"role": "user", "content": js_json({"untrustedConversation": turns})},
    ], max_tokens=6144, timeout=45, retries=1)
    advice = parse(PermitNeedAdvice, data)
    if advice is None:
        raise ai.AIUnavailable("Advice did not match the schema")
    return normalize_permit_advice(advice.model_dump())
