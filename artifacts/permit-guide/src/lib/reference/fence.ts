import {
  ATTESTATION, LEAD_ATTESTATION, EPA_LEAD_URL, missingFence, finishBlocked, onCapturedPath,
  showAccessories, showFenceHeight, showSiteWork, type FenceDraft,
} from "@/lib/fence";
import { basePacket, field } from "./common";
import type { AttachmentInput, DocumentListStatus } from "./types";

export function buildFenceReference(
  d: FenceDraft, documents: readonly AttachmentInput[],
  options: { applicantName?: string | null; documentsStatus?: DocumentListStatus } = {},
) {
  // Keep the stable internal ID so previous drafts and attachments remain compatible.
  const p = basePacket("fence", "EZ Building / EZ Permit", documents, options.documentsStatus);
  const project = [
    field("scope", "Scope of Work", d.scope),
    field("proposedUse", "Describe the Proposed Use", d.proposedUse),
    field("multipleUnits", "Includes Multiple Detached Dwelling Units", d.multipleUnits),
  ];
  if (showAccessories(d)) project.push(field("accessories", "Select the Other (Accessory) Structure Type", d.accessories));
  if (showFenceHeight(d)) project.push(field("fenceHeight", "What is the fence height?", d.fenceHeight));
  if (showSiteWork(d)) project.push(
    field("curbCut", "Curb Cut Needed?", d.curbCut),
    field("landDisturbance", "Land Disturbance?", d.landDisturbance),
    field("impervious", "Impervious Surface?", d.impervious),
    field("siteWorkType", "Select the Site Work Type", d.siteWorkType),
  );
  const applicants = [
    field("applicantName", "Applicant Customer Name", options.applicantName ?? "", "Account name if available; not a verified City applicant.", "account"),
    ...d.coApplicants.flatMap((c, i) => [
      field(`coApplicants.${i}.name`, `Co-Applicant ${i + 1} — Name`, c.name),
      field(`coApplicants.${i}.email`, `Co-Applicant ${i + 1} — Email Address`, c.email),
    ]),
    field("lessee", "Click to add lessee to application", d.lessee),
  ];
  if (d.lessee) applicants.push(
    field("lesseeName", "Lessee Name", d.lesseeName), field("lesseeAddress", "Lessee Address", d.lesseeAddress),
    field("lesseeCity", "Lessee City", d.lesseeCity), field("lesseeState", "Lessee State", d.lesseeState),
    field("lesseeZip", "Lessee Zip Code", d.lesseeZip),
  );
  const parcelNote = d.parcel?.source === "county" ? "County record, not ownership or permit verification." : "Captured illustrative example, not a live lookup or actual project.";
  const parcelSource = d.parcel?.source === "county" ? "county" : "practice";
  p.sections = [
    { title: "Getting Started", fields: [
      field("structureType", "Structure Type", d.structureType), field("workType", "Work Type", d.workType),
      field("description", "Describe the Proposed Work", d.description),
      field("value", "What is the Value of the Construction?", d.value),
      field("parentNumber", "Building and Development Application Parent Number", d.parentNumber, "Manually entered; not verified against City records."),
    ] },
    { title: "Project Information", fields: project },
    { title: "Application Information", fields: applicants },
    { title: "Location", fields: [
      field("parcelNumber", "Parcel Number", d.parcel?.parcelNumber ?? "", d.parcel ? parcelNote : undefined, parcelSource),
      field("parcelAddress", "Parcel Address", d.parcel?.address ?? "", undefined, parcelSource),
      field("netAcres", "Net Acres", d.parcel?.netAcres || null, d.parcel?.source === "county" ? "Unavailable from the county address service." : undefined, parcelSource),
      field("displayAddress", "Display Address", d.displayAddress),
      field("specificLocation", "Applicant Specific Location", d.specificLocation),
    ] },
    { title: "Finish — practice declarations only", fields: [
      field("applicationNumber", "Application Number", "Not issued by the City", undefined, "practice"),
      field("attest", "Applicant Attestation", d.attest, ATTESTATION),
      field("leadAttest", "Applicant Lead Attestation", d.leadAttest, `${LEAD_ATTESTATION}\nEPA reference: ${EPA_LEAD_URL}`),
    ] },
  ];
  p.review.issues = missingFence(d).map(m => `Missing observed field: ${m.label}`);
  const plan = finishBlocked(d, documents.filter(doc => !doc.workflow || doc.workflow === "fence").map(doc => ({ category: doc.category, workflow: "fence" as const })));
  if (plan) p.review.issues.push(plan);
  if (!onCapturedPath(d)) p.review.issues.push("This branch falls outside the captured residential fence path. Its complete requirements are not known.");
  if (!d.attest || !d.leadAttest) p.review.issues.push("One or both practice attestations are unchecked. No real attestation has been accepted.");
  if (p.documentsStatus === "loading" || p.documentsStatus === "unavailable") p.review.issues.push("The current attachment list has not been confirmed.");
  p.review.incomplete = p.review.issues.length > 0;
  p.warnings.push("The captured demo fee is not exported as a project fee. Confirm current fees in the official portal. An uploaded Scaled Site Plan is not a verified or approved plan.");
  if (d.parcel?.source === "captured-example") p.warnings.push("This draft contains a captured example property. Replace it with the actual project property before using the official portal.");
  return p;
}
