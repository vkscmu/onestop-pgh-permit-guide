import type { FieldInputField } from "@workspace/api-client-react";

export type FieldKey = FieldInputField;
export type Draft = Record<FieldKey, string>;

export const FIELD_KEYS: FieldKey[] = [
  "permitType", "description", "applicantRole", "contractor", "address", "specificLocation",
  "startDate", "endDate", "trafficImpact", "streetTree", "contactName", "email", "phone",
];

export const EMPTY_DRAFT: Draft = Object.fromEntries(FIELD_KEYS.map((k) => [k, ""])) as Draft;

export type FieldKind = "text" | "textarea" | "choice" | "date" | "email" | "tel";

export interface FieldMeta {
  key: FieldKey;
  label: string;
  kind: FieldKind;
  options?: string[];
  hint: string;
  placeholder?: string;
  maxLength?: number;
}

export const FIELDS: Record<FieldKey, FieldMeta> = {
  permitType: { key: "permitType", label: "Permit type", kind: "choice", options: ["Opening", "Barricade", "Pole"], hint: "This demo covers excavation (Opening), construction staging (Barricade), and Pole permits only. The City also has a separate Sidewalk Repair permit; confirm your category with DOMI." },
  description: { key: "description", label: "Describe the work", kind: "textarea", maxLength: 1500, placeholder: "e.g. Replace damaged sidewalk along the front of the property", hint: "This description prints on the permit, so write it plainly: what, where, and how much." },
  applicantRole: { key: "applicantRole", label: "Who is applying?", kind: "choice", options: ["Homeowner", "Contractor", "Other"], hint: "Choose Homeowner only if you actually own the property where the work happens." },
  contractor: { key: "contractor", label: "Contractor or company name", kind: "text", maxLength: 200, placeholder: "Company performing the work", hint: "Required for non-homeowners in this demo. Official contractor information is needed whenever the applicant is not doing the work, including homeowners hiring a contractor. Confirm registration, bond and insurance with DOMI." },
  address: { key: "address", label: "Street address or parcel ID", kind: "text", maxLength: 300, placeholder: "Street address or county parcel ID", hint: "Select a county record above, or enter a location manually. Editing this field clears the selected record. Explain any nearby-address substitution below. AI feedback is not record verification." },
  specificLocation: { key: "specificLocation", label: "Specific location (optional)", kind: "textarea", maxLength: 800, placeholder: "e.g. Sidewalk in front of the house, about 30 ft from the corner", hint: "Optional. Helpful when the work is not right at the address, or to explain a nearby-address substitution." },
  startDate: { key: "startDate", label: "Start date", kind: "date", hint: "Planned first day of work, including month, day, and year. Review timelines vary by permit type." },
  endDate: { key: "endDate", label: "End date", kind: "date", hint: "Planned last day, including month, day, and year. Must be on or after the start date." },
  trafficImpact: { key: "trafficImpact", label: "Traffic and sidewalk impact", kind: "textarea", maxLength: 1500, placeholder: "e.g. Sidewalk closed in front of the property for 3 days; pedestrians detoured; no road lanes closed", hint: "Describe any sidewalk or road closures, and how pedestrians and vehicles get around." },
  streetTree: { key: "streetTree", label: "Any street trees nearby?", kind: "choice", options: ["Yes", "No", "Unsure"], hint: "Identify any street trees the work could affect. Unsure is an honest answer." },
  contactName: { key: "contactName", label: "Contact name", kind: "text", maxLength: 200, placeholder: "A fictional name, please", hint: "Who the City would contact about this request." },
  email: { key: "email", label: "Email", kind: "email", maxLength: 254, placeholder: "name@example.com", hint: "Use a fictional address like name@example.com for this demo." },
  phone: { key: "phone", label: "Phone", kind: "tel", maxLength: 40, placeholder: "412-555-0142", hint: "A 555 number is perfect for the demo." },
};

export const STEPS: { id: string; title: string; blurb: string; fields: FieldKey[] }[] = [
  { id: "contact", title: "Contact", blurb: "Start with who to reach. Save a draft and finish at your own pace.", fields: ["contactName", "email", "phone"] },
  { id: "project", title: "Project", blurb: "What kind of work, and who is doing it.", fields: ["permitType", "description", "applicantRole", "contractor"] },
  { id: "location", title: "Location", blurb: "Where the work happens.", fields: ["address", "specificLocation"] },
  { id: "schedule", title: "Schedule & impacts", blurb: "When, and what it means for the street.", fields: ["startDate", "endDate", "trafficImpact", "streetTree"] },
  { id: "review", title: "Review", blurb: "Check everything before you finish.", fields: [] },
];

export const SAMPLE: Draft = {
  permitType: "Opening",
  description: "Excavate a 20 ft long, 3 ft wide utility trench in the right-of-way in front of the property to replace a service line. Fictional example, not a work plan.",
  applicantRole: "Homeowner",
  contractor: "",
  address: "1200 Example Way, Pittsburgh, PA 15200 (fictional)",
  specificLocation: "Public sidewalk directly in front of the house, between the driveway and the corner.",
  startDate: new Date(Date.now() + 35 * 86400000).toISOString().slice(0, 10),
  endDate: new Date(Date.now() + 39 * 86400000).toISOString().slice(0, 10),
  trafficImpact: "Sidewalk closed in front of the property for 5 days. Pedestrians detoured to the opposite sidewalk with signs at each crosswalk. No road lanes closed.",
  streetTree: "Yes",
  contactName: "Dana Kowalczyk (fictional)",
  email: "dana.k@example.com",
  phone: "412-555-0142",
};

export function isRequired(key: FieldKey, d: Draft) {
  if (key === "specificLocation") return false;
  if (key === "contractor") return d.applicantRole !== "" && d.applicantRole !== "Homeowner";
  return true;
}

export function isVisible(key: FieldKey, d: Draft) {
  if (key === "contractor") return d.applicantRole !== "" && d.applicantRole !== "Homeowner";
  return true;
}

export function localError(key: FieldKey, d: Draft, referenceDay = new Date().toISOString().slice(0, 10)): string | null {
  const v = d[key].trim();
  if (!v) return isRequired(key, d) ? "This one is needed before you finish." : null;
  if (key === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "That doesn't look like an email address yet.";
  if (FIELDS[key].options && !FIELDS[key].options.includes(v)) return "Choose one of the listed options.";
  if (key === "startDate" || key === "endDate") {
    const time = /^\d{4}-\d{2}-\d{2}$/.test(v) && !v.startsWith("0000") ? Date.parse(`${v}T00:00:00Z`) : NaN;
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== v) return "Please pick a valid date with month, day, and four-digit year.";
  }
  if (key === "startDate" && v < referenceDay) return "Choose today or a future date for this demo; ask DOMI about work already started.";
  if (key === "startDate" && d.endDate && v > d.endDate) return "Start date is after the end date.";
  if (key === "endDate" && d.startDate && v < d.startDate) return "End date is before the start date.";
  if (key === "phone" && (!/^\+?[\d\s().-]+$/.test(v) || v.replace(/\D/g, "").length < 10 || v.replace(/\D/g, "").length > 15)) return "Use a phone number with an area code (10–15 digits).";
  return null;
}

export function missingFields(d: Draft, referenceDay?: string): FieldKey[] {
  return FIELD_KEYS.filter((k) => isVisible(k, d) && localError(k, d, referenceDay));
}

export function stepOf(key: FieldKey) {
  return STEPS.findIndex((s) => s.fields.includes(key));
}

export const STORAGE_KEY = "onestoppgh-permit-guide-draft-v1";
export const PORTAL_URL = "https://onestoppgh.pittsburghpa.gov/pghprod/pub/lms/Login.aspx";
export const SUPPORT_MAIL = "mailto:DOMIpermits@pittsburghpa.gov";
export const GUIDE_PDF = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/permit-guide.pdf`;

export const DOC_CHECKLIST = [
  "Site sketch or plan showing where the work happens",
  "Traffic or pedestrian control plan, if a sidewalk or lane is closed",
  "Certificate of insurance and General Contractor registration, if a contractor applies",
  "PA One Call serial number for excavation, if available",
  "Notes on any street trees the work could affect",
];
