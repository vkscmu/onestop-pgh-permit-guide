import { EMPTY_DRAFT, FIELD_KEYS, FIELDS, STEPS, missingFields, type Draft } from "./intake";
import type { PermitDraftSnapshot } from "@workspace/api-client-react";
import type { LocationSelection } from "../components/location-lookup";

export interface Saved { draft: Draft; step: number; ack: boolean; doneAt: string | null; location?: LocationSelection | null }

export function snapshotOf(value: Saved): PermitDraftSnapshot {
  return { draft: value.draft, stepId: STEPS[value.step].id as PermitDraftSnapshot["stepId"],
    ack: value.ack, doneAt: value.doneAt, location: value.location ?? null };
}

export function restoreDraft(raw: string | null): Saved {
  const empty: Saved = { draft: { ...EMPTY_DRAFT }, step: 0, ack: false, doneAt: null };
  try {
    const p = JSON.parse(raw ?? "null");
    if (!p || typeof p !== "object") return empty;
    for (const key of FIELD_KEYS) {
      const value = p.draft?.[key];
      if (typeof value === "string") empty.draft[key] = value.slice(0, FIELDS[key].maxLength ?? 100);
    }
    const oldSteps = ["project", "location", "schedule", "contact", "review"];
    const stepId = typeof p.stepId === "string" ? p.stepId
      : Number.isInteger(p.step) ? oldSteps[Math.min(Math.max(p.step, 0), 4)] : "contact";
    empty.step = Math.max(0, STEPS.findIndex(s => s.id === stepId));
    empty.ack = p.ack === true;
    const l = p.location;
    empty.location = l && l.value === empty.draft.address
      && typeof l.record?.address === "string" && typeof l.record?.municipality === "string"
      && typeof l.record?.parcelId === "string" && typeof l.checkedAt === "string"
      && Number.isFinite(Date.parse(l.checkedAt)) ? l : null;
    // A receipt records completeness at completion, not at the date it is reopened.
    // Active drafts still use today's date when reviewed or edited.
    if (empty.ack && typeof p.doneAt === "string" && !Number.isNaN(Date.parse(p.doneAt))) {
      const completedDay = new Date(p.doneAt).toISOString().slice(0, 10);
      if (missingFields(empty.draft, completedDay).length === 0) empty.doneAt = p.doneAt;
    }
    return empty;
  } catch { return empty; }
}
