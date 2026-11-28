import { WORKFLOWS, matchesCapturedPath, missingAnswers, visibleField, type WorkflowDraft, type WorkflowId } from "@workspace/permit-workflows";
import { basePacket, field } from "./common";
import type { AttachmentInput, DocumentListStatus, ReferencePacket } from "./types";
import { coApplicantIssues, shareableDraft } from "@/lib/workflow";

/** Portal-ordered reference for an incomplete or complete practice draft. Hidden dependent answers are excluded. */
export function buildWorkflowReference(id: WorkflowId, raw: WorkflowDraft, documents: readonly AttachmentInput[] = [],
  documentsStatus: DocumentListStatus = "loaded", projectName?: string): ReferencePacket {
  const w = WORKFLOWS[id];
  const d = shareableDraft(w, raw);
  const p = basePacket(id, `${w.title} (practice)`, documents, documentsStatus);
  if (projectName) p.projectName = projectName;
  for (const s of w.portalSteps) {
    if (s.id === "documents") continue;
    if (s.id === "review") continue;
    const fields = s.fields.filter(f => visibleField(f, d.answers)).map(f => {
      const v = d.answers[f.id];
      const value = f.kind === "multi" ? (Array.isArray(v) ? v : []) : typeof v === "string" ? v : "";
      return field(f.id, f.label, value, f.note, s.id === "license" ? "practice" : "resident");
    });
    if (s.id === "people" && w.hasCoApplicants) {
      d.coApplicants.forEach((c, i) => {
        fields.push(field(`coApplicants.${i}.name`, `Co-applicant ${i + 1} Name`, c.name));
        fields.push(field(`coApplicants.${i}.email`, `Co-applicant ${i + 1} Email`, c.email));
      });
      if (!d.coApplicants.length) fields.push(field("coApplicants", "Co-Applicants", null, "No co-applicants entered."));
    }
    p.sections.push({ title: s.id === "license" ? `${s.title} — not verified` : s.title, fields });
  }
  if (Object.keys(w.documentTypes).length) p.sections.push({ title: "Documents — captured path", fields: [
    field("requiredDocuments", "Required in the captured scenario only", w.requiredDocuments.length ? [...w.requiredDocuments] : [],
      w.requiredDocuments.length ? "Other options may have different requirements." : "None specifically established in the capture; this is not an exemption.", "portal-default"),
  ] });
  p.sections.push({ title: "Historical fee snapshot (not a quote)", fields: [field("feeSnapshot", "Captured example fee", w.feeSnapshot, "Not calculated for your project.", "portal-default")] });
  p.review.issues = [...missingAnswers(w, d).map(l => `${l} has not been answered.`), ...coApplicantIssues(d)];
  if (!matchesCapturedPath(id, d.answers)) p.review.issues.push("Choices differ from the explored path; unvisited questions and document requirements need City confirmation.");
  if (documentsStatus !== "loaded") p.review.issues.push("Attachment list was not available from a signed-in project; no attachment completeness is established.");
  else if (matchesCapturedPath(id, d.answers)) {
    p.review.issues.push(...w.requiredDocuments.filter(c => !documents.some(doc => doc.category === c)).map(c => `Captured required document not attached: ${c}.`));
  }
  p.warnings.push(`Source coverage: ${w.limitation}`, "Observed captures are not exhaustive. Unvisited branches may have additional questions or document requirements.");
  if (!w.finishCaptured) {
    p.review.issues.push("Final review was not available in the capture. This practice stops at License Selection; no license, contractor or homeowner eligibility was verified.");
  }
  if (id === "pre-application") p.warnings.push("No meeting has been requested, scheduled or confirmed. Captured meeting dates were historical, not live availability.");
  p.review.incomplete = p.review.issues.length > 0;
  return p;
}
