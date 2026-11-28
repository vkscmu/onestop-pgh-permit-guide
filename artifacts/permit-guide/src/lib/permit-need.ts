import type { PermitNeedAdvice, PermitNeedRecommendationSimulator, PermitNeedTurn } from "@workspace/api-client-react";

export const MAX_TURNS = 30;
export const MAX_CHARS = 3000;
export const HANDOFF_KEY = "permitNeed.handoff.v1";

export type NeedTurn = { id: string; role: "user" | "assistant"; content: string; source: "typed" | "voice" };
/** Advice is pinned to the exact conversation it answered. */
export type PinnedAdvice = { advice: PermitNeedAdvice; throughId: string; count: number };

export const SIMULATOR_ROUTES: Record<PermitNeedRecommendationSimulator, { href: string; label: string }> = {
  building: { href: "/ez-building", label: "EZ Building" },
  row: { href: "/right-of-way", label: "Right-of-way request" },
  mechanical: { href: "/ez-mechanical", label: "EZ Mechanical" },
  electrical: { href: "/ez-electrical", label: "EZ Electrical" },
  "occupancy-only": { href: "/occupancy-only", label: "Occupancy Only (Building & Development)" },
  "pre-application": { href: "/pre-application-meeting", label: "Optional Pre-Application Meeting" },
  "demolition-entire": { href: "/demolition-entire", label: "Demolition — Entire Structure" },
  "demolition-interior": { href: "/demolition-interior", label: "Demolition — Interior Only" },
  "standard-electrical": { href: "/standard-electrical", label: "Standard Electrical (not EZ)" },
  "standard-mechanical": { href: "/standard-mechanical", label: "Standard Mechanical (not EZ)" },
};

export const OUTCOME_COPY: Record<PermitNeedAdvice["outcome"], { label: string; tone: string }> = {
  needs_details: { label: "A few more details needed", tone: "Tell the guide a bit more before choosing a form." },
  may_be_exempt: { label: "May not need this permit", tone: "Possibly on the City's no-permit list. Zoning or other approvals can still apply, so confirm with the City before starting." },
  review_needed: { label: "Likely needs a permit review", tone: "Practice the matching simulator below. The City decides what actually applies." },
  confirm_with_city: { label: "Confirm with the City first", tone: "This one is unclear or outside what the simulators cover. Ask the City before filling anything out." },
};

const isStr = (v: unknown, max = MAX_CHARS * 4): v is string => typeof v === "string" && v.length <= max;

export function isTurns(v: unknown): v is NeedTurn[] {
  return Array.isArray(v) && v.length <= 400 && v.every(t => t && typeof t === "object" && isStr(t.id, 200) &&
    (t.role === "user" || t.role === "assistant") && isStr(t.content) && (t.source === "typed" || t.source === "voice"));
}

export function isPinned(v: unknown): v is PinnedAdvice | null {
  if (v === null) return true;
  const p = v as PinnedAdvice;
  const a = p?.advice;
  return !!a && isStr(p.throughId, 200) && typeof p.count === "number" && isStr(a.answer) && isStr(a.projectSummary) &&
    Object.hasOwn(OUTCOME_COPY, a.outcome) && Array.isArray(a.recommendations) && a.recommendations.length <= 10 &&
    a.recommendations.every(r => r && Object.hasOwn(SIMULATOR_ROUTES, r.simulator) && isStr(r.reason));
}

/** The advice only counts while the conversation it answered is unchanged. */
export function currentAdvice(pinned: PinnedAdvice | null, turns: NeedTurn[]) {
  if (!pinned) return null;
  const idx = turns.findIndex(t => t.id === pinned.throughId);
  return idx >= 0 && pinned.count === turns.length && turns.length - 1 === idx ? pinned.advice : null;
}

export function toApiTurns(turns: NeedTurn[]): PermitNeedTurn[] {
  return turns.map(({ role, content }) => ({ role, content }));
}

/** Why a conversation cannot be reviewed as-is. Never silently trims early context. */
export function reviewBlocker(turns: NeedTurn[]) {
  if (!turns.some(t => t.role === "user")) return "Describe your planned work first.";
  if (turns.length > MAX_TURNS) return `This conversation has ${turns.length} messages; reviews accept up to ${MAX_TURNS}. Start over with a short summary of your project so no early details are lost.`;
  if (turns.some(t => !t.content.trim() || t.content.length > MAX_CHARS)) return `One message is longer than ${MAX_CHARS} characters. Start over and describe the project in shorter messages.`;
  return "";
}

export function apiFailure(error: unknown, fallback: string) {
  const f = error as { status?: number; data?: { error?: unknown }; headers?: Headers };
  const status = f?.status ?? 0;
  const message = [400, 401, 403, 413, 429, 503].includes(status) && typeof f.data?.error === "string" ? f.data.error
    : status === 401 ? "Your sign-in expired. Sign in again to use voice." : fallback;
  const seconds = Number(f?.headers?.get?.("Retry-After"));
  return { message, seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : 0 };
}

export const newId = (p: string) => `${p}:${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)}`;
