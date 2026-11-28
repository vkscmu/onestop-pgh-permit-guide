import {
  WORKFLOWS, emptyWorkflowDraft, validWorkflowDraft, visibleField,
  type Answers, type WorkflowDefinition, type WorkflowDraft, type WorkflowField, type WorkflowId,
} from "@workspace/permit-workflows";

export const writeOptions = { credentials: "include" as const, headers: { "X-Requested-With": "permit-guide" } };
export const CAPTURE_NOTE = "Captured November 27–28, 2026 in the OneStopPGH portal.";

/** Short labels for navigation, landing cards and helper headings. */
export const WORKFLOW_META: Record<WorkflowId, { short: string; kicker: string; steps: string }> = {
  "occupancy-only": { short: "Occupancy Only", kicker: "Building & Development · Use/occupancy", steps: "6 captured steps" },
  "pre-application": { short: "Pre-Application", kicker: "Optional meeting · City staff", steps: "6 captured steps" },
  "demolition-entire": { short: "Demolition (entire)", kicker: "Demolition permit", steps: "5 captured steps" },
  "demolition-interior": { short: "Interior demolition", kicker: "Building & Development · House Interior", steps: "Stops at License Selection" },
  "standard-electrical": { short: "Standard Electrical", kicker: "Trade permit · not EZ", steps: "5 captured steps" },
  "standard-mechanical": { short: "Standard Mechanical", kicker: "Trade permit · not EZ", steps: "5 captured steps" },
};

export const guestKey = (id: WorkflowId) => `permit.workflow.${id}.guest.v1`;
export const importMarkerKey = (id: WorkflowId, owner: string, project: string) => `permit.workflow.${id}.import-handled.${owner}.${project}`;
export const guideKey = (id: WorkflowId, owner: string, project: string) => `permit.workflow-guide.${id}.${owner}.${project}`;

export function allFields(w: WorkflowDefinition): WorkflowField[] { return w.portalSteps.flatMap(s => s.fields); }

export function isEmptyDraft(d: WorkflowDraft) {
  return d.coApplicants.every(p => !p.name.trim() && !p.email.trim())
    && Object.values(d.answers).every(v => Array.isArray(v) ? v.length === 0 : !v.trim());
}

/** Parse untrusted stored JSON; never returns another workflow's or malformed data. */
export function parseDraft(id: WorkflowId, raw: string | null): WorkflowDraft | null {
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    return validWorkflowDraft(WORKFLOWS[id], value) ? value : null;
  } catch { return null; }
}

/**
 * Hidden dependent answers are retained while editing (so toggling back is not destructive),
 * but are never included in summaries, exports or helper context.
 */
export function visibleAnswers(w: WorkflowDefinition, answers: Answers): Answers {
  const out: Answers = {};
  for (const f of allFields(w)) {
    const v = answers[f.id];
    if (v === undefined || !visibleField(f, answers)) continue;
    out[f.id] = v;
  }
  return out;
}
export function hiddenAnswerLabels(w: WorkflowDefinition, answers: Answers) {
  return allFields(w).filter(f => !visibleField(f, answers) && (answers[f.id]?.length ?? 0) > 0).map(f => f.label);
}
export function withoutHidden(w: WorkflowDefinition, d: WorkflowDraft): WorkflowDraft {
  return { ...d, answers: visibleAnswers(w, d.answers) };
}
/** Draft for the helper/export: visible answers and only non-blank co-applicant rows. */
export function shareableDraft(w: WorkflowDefinition, d: WorkflowDraft): WorkflowDraft {
  return { ...withoutHidden(w, d), coApplicants: d.coApplicants.filter(p => p.name.trim() || p.email.trim()) };
}

export function coApplicantIssues(d: WorkflowDraft) {
  const issues: string[] = [];
  d.coApplicants.forEach((p, i) => {
    if (!p.name.trim() && !p.email.trim()) return;
    if (!p.name.trim()) issues.push(`Co-applicant ${i + 1} has an email but no name.`);
    if (p.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) issues.push(`Co-applicant ${i + 1} email does not look like an email address.`);
  });
  return issues;
}

export function sectionProgress(w: WorkflowDefinition, sectionIndex: number, d: WorkflowDraft, ordered = w.portalSteps) {
  const s = ordered[sectionIndex];
  const fields = s.fields.filter(f => visibleField(f, d.answers));
  const answered = fields.filter(f => (d.answers[f.id]?.length ?? 0) > 0).length;
  const missing = fields.filter(f => f.required && !(d.answers[f.id]?.length)).length;
  return { total: fields.length, answered, missing };
}

export function displayAnswer(v: string | string[] | undefined) {
  if (v === undefined || v.length === 0) return "";
  return Array.isArray(v) ? v.join(", ") : v;
}

export { emptyWorkflowDraft };
