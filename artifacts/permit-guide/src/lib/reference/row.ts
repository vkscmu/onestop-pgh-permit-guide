import { FIELDS, STEPS, isVisible, missingFields, type Draft } from "@/lib/intake";
import type { LocationSelection } from "@/components/location-lookup";
import { basePacket, field } from "./common";
import type { AttachmentInput, DocumentListStatus } from "./types";

export function buildRowReference(
  d: Draft, documents: readonly AttachmentInput[],
  options: { projectName?: string | null; location?: LocationSelection | null; acknowledged?: boolean; completedAt?: string | null; documentsStatus?: DocumentListStatus } = {},
) {
  const p = basePacket("right-of-way", "Right-of-way permit", documents, options.documentsStatus);
  if (options.projectName?.trim()) p.projectName = options.projectName.trim();
  p.sections = STEPS.filter(s => s.fields.length).map(s => ({
    title: s.title, fields: s.fields.filter(k => isVisible(k, d)).map(k => field(k, FIELDS[k].label, d[k])),
  }));
  if (options.location) p.sections.push({ title: "County record context — not official verification", fields: [
    field("county.parcelId", "Selected county Parcel Number", options.location.record.parcelId, undefined, "county"),
    field("county.address", "Selected county Address", options.location.record.address, undefined, "county"),
    field("county.municipality", "County municipality", options.location.record.municipality, "A postal address saying Pittsburgh is not City jurisdiction verification.", "county"),
    field("county.checkedAt", "County record checked at", options.location.checkedAt, undefined, "county"),
  ] });
  p.sections.push({ title: "Practice review", fields: [
    field("acknowledged", "Practice-only acknowledgement", options.acknowledged ?? false, "Not an official attestation or approval."),
    field("completedAt", "Practice draft finished at", options.completedAt ?? null, "Does not indicate a City submission.", "practice"),
  ] });
  p.review.issues = missingFields(d).map(k => `Practice check: review ${FIELDS[k].label}.`);
  if (!options.acknowledged) p.review.issues.push("The practice-only acknowledgement is unchecked.");
  if (p.documentsStatus === "loading" || p.documentsStatus === "unavailable") p.review.issues.push("The current attachment list has not been confirmed.");
  p.review.incomplete = p.review.issues.length > 0;
  p.warnings.push("Right-of-way process guidance includes a historical May 2020 source. Confirm current permit categories, contractor information, dates, fees and required attachments with the City.");
  return p;
}
