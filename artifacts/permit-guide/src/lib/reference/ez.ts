import {
  buildSummary, LICENSE_INCOMPLETE, LICENSE_RULES, SELF_PERFORMANCE_WORDING,
  selfPerformanceAvailable, scopeFor, structureDescription, TRADE_META, type EzDraft, type Trade,
} from "@/lib/ez";
import { basePacket, field } from "./common";

export function buildEzReference(trade: Trade, d: EzDraft, applicantName?: string | null) {
  const p = basePacket(`ez-${trade}`, TRADE_META[trade].name, [], "not-applicable");
  const eligibility = [
    field("structureType", "Structure Type", d.structureType),
    field("totalProjectValue", "Total Project Value", d.totalProjectValue),
  ];
  if (trade === "electrical") eligibility.push(field("spid", "Duquesne Light Look Up Number (SPID #)", d.spid, "Resident-entered; no utility lookup or verification performed."));
  const self = selfPerformanceAvailable(trade, d);
  const license = self && d.nonContractor ? [
    field("nonContractor", "Enter Non-Contractor Applicant", true),
    field("selfAttest", "Self Performance Attestation", d.selfAttest, SELF_PERFORMANCE_WORDING),
  ] : [
    ...(self ? [field("nonContractor", "Enter Non-Contractor Applicant", false)] : []),
    field("licenseNumber", "City License Number", d.licenseNumber, `Not verified or assigned. Observed format: ${TRADE_META[trade].licenseFormat}.`),
  ];
  p.sections = [
    { title: "Eligibility", fields: eligibility },
    { title: "Location", fields: [
      field("parcelNumber", "Parcel Number", d.parcel?.parcelNumber ?? "", "County record selection is not ownership or eligibility verification.", "county"),
      field("parcelAddress", "Parcel Address", d.parcel?.address ?? "", undefined, "county"),
      field("netAcres", "Net Acres", null, "Unavailable from county address records.", "county"),
      field("displayAddress", "Display Address", d.displayAddress),
    ] },
    { title: "Work-scope selection", fields: [field("scope", "Selected work-scope button", scopeFor(trade, d.scope)?.button ?? "")] },
    { title: "Getting Started — recorded scope summary", fields: [
      ...buildSummary(trade, d, applicantName ?? null).map((r, i) => field(`summary.${i}`, r.label, r.value, r.note,
        r.provenance === "portal-default" ? "portal-default" : r.provenance === "account" ? "account" : "practice")),
      field("structureDescription", "Description (Structure type - work type)", structureDescription(trade, d),
        "Generated text is recorded portal behavior for the captured branch, not a resident declaration of actual authorized construction.", "portal-default"),
    ] },
    { title: "License Selection — not verified", fields: license },
  ];
  p.review.issues = [LICENSE_INCOMPLETE, "Finish, final fees and submission controls were not captured. This reference can still be used to prepare entered answers."];
  if (!d.structureType) p.review.issues.push("Structure Type has not been selected.");
  if (!d.scope) p.review.issues.push("A single work scope has not been selected.");
  if (!d.parcel || !d.displayAddress) p.review.issues.push("A parcel and its Display Address have not both been selected.");
  p.warnings.push(...LICENSE_RULES, "No City license lookup, assignment, accepted self-performance attestation, payment or official submission occurred. No attachment step was observed in this capture.");
  return p;
}
