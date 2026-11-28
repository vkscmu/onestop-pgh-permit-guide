/**
 * EZ Mechanical / EZ Electrical practice data, captured from OneStopPGH on 2026-11-27.
 * Only observed labels, options and read-only defaults are reproduced. The capture's
 * illustrative project values (property, applicant, draft numbers) are intentionally NOT used.
 */
export type Trade = "mechanical" | "electrical";

export const CAPTURE_DATE = "November 27, 2026";
export const RESIDENTIAL_SF = "Residential - Single Family";
export const STRUCTURE_TYPES = ["Commercial - All other uses", RESIDENTIAL_SF, "Residential - Two-Family"] as const;

export const LICENSE_INCOMPLETE =
  "The License Selection step is incomplete. Please return to this step and answer required fields before moving to the Finish step.";

export const SELF_PERFORMANCE_WORDING =
  "I confirm that: I own this property, it is my primary residence, and I will personally perform all work covered by this permit without using subcontractors.";

export const LICENSE_RULES = [
  "License must be active. Related contractor must have valid general liability, workers compensation, and tax compliance letter.",
  "If the applicant is also the license holder, their City-issued trade license still must be entered.",
  "Portal says a license holder associated with a different account must confirm the assignment after submission. No assignment was submitted.",
] as const;

export interface ScopeDef {
  key: string;
  button: string;
  workScope: string;
  jobLocation: string;
  workDescription: string;
  workType: "ADDITION / ALTERATION" | "MINOR ALTERATION";
  /** Caveat shown next to a generated default that looked inconsistent in the capture. */
  caveat?: { field: "Work Scope:" | "Work Description"; text: string };
}

export const SCOPES: Record<Trade, ScopeDef[]> = {
  mechanical: [
    {
      key: "heating-ventilation", button: "HEATING/VENTILATION SYSTEM", workScope: "-", jobLocation: "EZ Permit",
      workDescription: "EZ Permit - Heating/Ventilation System", workType: "ADDITION / ALTERATION",
      caveat: { field: "Work Scope:", text: "The portal showed only a dash here for this scope. That is the observed default, not a blank you need to fill." },
    },
    {
      key: "mechanical-exterior", button: "MECHANICAL EQUIPMENT - EXTERIOR", workScope: "MECHANICAL EQUIPMENT - EXTERIOR", jobLocation: "EZ Permit - See Provided Address",
      workDescription: "EZ Permit - Power and lighting", workType: "ADDITION / ALTERATION",
      caveat: { field: "Work Description", text: "Observed inconsistent default. The portal filled this mechanical scope with an electrical-sounding description. It is not a requirement to do electrical work." },
    },
  ],
  electrical: [
    { key: "replacement-devices", button: "REPLACEMENT OF DEVICES/FIXTURES", workScope: "Replacement of devices (in kind), Replacement of fixtures (in kind)", jobLocation: "EZ Permit", workDescription: "EZ Permit - Replacement of Devices/Fixtures In Kind", workType: "MINOR ALTERATION" },
    { key: "power-lighting", button: "POWER AND LIGHTING", workScope: "Power and lighting", jobLocation: "EZ Permit - See Provided Address", workDescription: "EZ Permit - Power and lighting", workType: "ADDITION / ALTERATION" },
    { key: "roof-solar", button: "ROOF MOUNTED SOLAR", workScope: "Roof Mounted Solar PV Array", jobLocation: "EZ Permit", workDescription: "EZ Permit - Roof Mounted Solar", workType: "ADDITION / ALTERATION" },
    { key: "service-reconnect", button: "SERVICE RECONNECT", workScope: "SERVICE RECONNECT IN-KIND", jobLocation: "EZ Permit", workDescription: "EZ Permit - Service Reconnect", workType: "ADDITION / ALTERATION" },
  ],
};

export const TRADE_META: Record<Trade, { name: string; short: string; licenseFormat: string; licensePattern: RegExp; licensePrefix: string }> = {
  mechanical: { name: "EZ Mechanical", short: "Mechanical", licenseFormat: "HV-XXXX-XXXXXX or HV0XXXX", licensePattern: /^(HV-[A-Z0-9]{4}-[A-Z0-9]{6}|HV0[A-Z0-9]{4})$/i, licensePrefix: "HV" },
  electrical: { name: "EZ Electrical", short: "Electrical", licenseFormat: "EL-XXXX-XXXXXX or EL0XXXX", licensePattern: /^(EL-[A-Z0-9]{4}-[A-Z0-9]{6}|EL0[A-Z0-9]{4})$/i, licensePrefix: "EL" },
};

export interface EzParcel { parcelNumber: string; address: string; netAcres: null; source: "county"; checkedAt: string }

export interface EzDraft {
  structureType: string;
  totalProjectValue: string;
  /** Electrical only: Duquesne Light Look Up Number (SPID #). */
  spid: string;
  parcelSearch: string;
  parcel: EzParcel | null;
  displayAddress: string;
  scope: string;
  licenseNumber: string;
  licenseSearched: boolean;
  nonContractor: boolean;
  selfAttest: boolean;
}

export const EMPTY_EZ: EzDraft = {
  structureType: "", totalProjectValue: "", spid: "", parcelSearch: "", parcel: null, displayAddress: "",
  scope: "", licenseNumber: "", licenseSearched: false, nonContractor: false, selfAttest: false,
};

export const EZ_STEPS = [
  { id: "eligibility", title: "Eligibility" },
  { id: "getting-started", title: "Getting Started" },
  { id: "license", title: "License Selection" },
  { id: "finish", title: "Finish" },
] as const;
export const LICENSE_STEP = 2;
export const FINISH_STEP = 3;

export const scopeFor = (trade: Trade, key: string) => SCOPES[trade].find(s => s.key === key) ?? null;
/** Only Residential - Single Family downstream values were observed. */
export const onCapturedPath = (d: EzDraft) => d.structureType === RESIDENTIAL_SF;

/** Self-performance controls were only observed for electrical replacement of devices/fixtures (MINOR ALTERATION). */
export const selfPerformanceAvailable = (trade: Trade, d: EzDraft) =>
  trade === "electrical" && d.scope === "replacement-devices" && onCapturedPath(d);

/** Clear anything that depended on the old scope or structure type. Eligibility data is preserved. */
const clearDependents = (d: EzDraft): EzDraft => ({ ...d, nonContractor: false, selfAttest: false, licenseSearched: false });
export const changeScope = (d: EzDraft, scope: string): EzDraft => scope === d.scope ? d : { ...clearDependents(d), scope };
export const changeStructure = (d: EzDraft, structureType: string): EzDraft => structureType === d.structureType ? d : { ...clearDependents(d), structureType };

export interface SummaryRow { label: string; value: string; note?: string; provenance: "account" | "selection" | "portal-default" | "practice" | "not-captured" }

export function buildSummary(trade: Trade, d: EzDraft, applicantName: string | null): SummaryRow[] {
  const scope = scopeFor(trade, d.scope);
  const captured = onCapturedPath(d);
  const nc = "Not captured for this structure type";
  const rows: SummaryRow[] = [
    { label: "Application Number", value: "Not issued (practice draft)", provenance: "practice", note: "The real portal assigns a number. This practice space never creates one." },
    { label: "Applicant Customer Name", value: applicantName || "Not provided", provenance: "account", note: applicantName ? "From your signed-in account." : "Sign in to show your account name. Guests see this placeholder." },
    { label: "Parcel Numbers", value: d.parcel?.parcelNumber || "Not selected", provenance: "selection" },
    { label: "Permit Location", value: d.displayAddress || "Not selected", provenance: "selection" },
  ];
  const def = (label: "Work Scope:" | "Job Location" | "Work Description", v: string | undefined): SummaryRow =>
    !scope ? { label, value: "Choose a work scope", provenance: "selection" }
      : !captured ? { label, value: nc, provenance: "not-captured" }
        : { label, value: v ?? "", provenance: "portal-default", note: scope.caveat?.field === label ? scope.caveat.text : undefined };
  rows.push(def("Work Scope:", scope?.workScope), def("Job Location", scope?.jobLocation), def("Work Description", scope?.workDescription));
  return rows;
}

/** Header description as observed. Returns null when the branch was not captured. */
export function structureDescription(trade: Trade, d: EzDraft): string | null {
  if (!d.structureType) return "-";
  if (!onCapturedPath(d)) return null;
  const scope = scopeFor(trade, d.scope);
  return scope ? `(${d.structureType} - ${scope.workType})` : `(${d.structureType})`;
}

/** Finish is never reachable: the Finish page was not captured. */
export const finishBlocked = () => LICENSE_INCOMPLETE;

export const licenseFormatOk = (trade: Trade, n: string) => TRADE_META[trade].licensePattern.test(n.trim());

export function ezContext(trade: Trade, d: EzDraft, step: number, focus?: string): Record<string, string> {
  const s = scopeFor(trade, d.scope);
  const c: Record<string, string> = {
    trade, step: EZ_STEPS[step]?.title ?? "", structureType: d.structureType, totalProjectValue: d.totalProjectValue,
    parcelSelected: d.parcel ? "yes" : "no", displayAddressChosen: d.displayAddress ? "yes" : "no",
    scope: s?.button ?? "", licenseNumberEntered: d.licenseNumber.trim() ? "yes" : "no",
  };
  if (trade === "electrical") { c.spidEntered = d.spid.trim() ? "yes" : "no"; c.nonContractor = d.nonContractor ? "checked" : "unchecked"; c.selfAttest = d.selfAttest ? "checked" : "unchecked"; }
  if (focus) c.focusField = focus;
  return c;
}

/* ---------- browser storage ---------- */
export const ezStorageKey = (trade: Trade, userId?: string | null) => `onestoppgh-ez-${trade}-draft-v1:${userId ? `user:${userId}` : "guest"}`;
interface EzSaved { version: 1; trade: Trade; draft: EzDraft; step: number; savedAt: string }

const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 2000) : "");
function sanitize(trade: Trade, r: Record<string, unknown>): EzDraft {
  const p = r.parcel as Record<string, unknown> | null;
  const parcel: EzParcel | null = p && typeof p === "object" && typeof p.parcelNumber === "string" && p.source === "county"
    ? { parcelNumber: str(p.parcelNumber), address: str(p.address), netAcres: null, source: "county", checkedAt: str(p.checkedAt) } : null;
  const d: EzDraft = {
    structureType: (STRUCTURE_TYPES as readonly string[]).includes(str(r.structureType)) ? str(r.structureType) : "",
    totalProjectValue: str(r.totalProjectValue), spid: trade === "electrical" ? str(r.spid) : "",
    parcelSearch: str(r.parcelSearch), parcel, displayAddress: parcel && str(r.displayAddress) === parcel.address ? parcel.address : "",
    scope: scopeFor(trade, str(r.scope)) ? str(r.scope) : "", licenseNumber: str(r.licenseNumber).slice(0, 40),
    licenseSearched: r.licenseSearched === true, nonContractor: r.nonContractor === true, selfAttest: r.selfAttest === true,
  };
  if (!selfPerformanceAvailable(trade, d)) { d.nonContractor = false; d.selfAttest = false; }
  if (!d.nonContractor) d.selfAttest = false;
  return d;
}

export function loadEz(trade: Trade, userId?: string | null): { saved: { draft: EzDraft; step: number; savedAt: string } | null; error: string | null } {
  try {
    const raw = localStorage.getItem(ezStorageKey(trade, userId));
    if (!raw) return { saved: null, error: null };
    const v = JSON.parse(raw) as Partial<EzSaved>;
    if (v.version !== 1) return { saved: null, error: "This saved EZ draft uses an unknown format and was not loaded." };
    if (v.trade !== trade || !v.draft) return { saved: null, error: null };
    const step = typeof v.step === "number" && Number.isInteger(v.step)
      ? Math.min(LICENSE_STEP, Math.max(0, v.step)) : 0;
    return { saved: { draft: sanitize(trade, v.draft as unknown as Record<string, unknown>), step, savedAt: str(v.savedAt) }, error: null };
  } catch { return { saved: null, error: "Your saved practice draft could not be read, so a blank draft was started." }; }
}

export function saveEz(trade: Trade, userId: string | null | undefined, draft: EzDraft, step: number): { ok: true; savedAt: string } | { ok: false; error: string } {
  const savedAt = new Date().toISOString();
  try {
    localStorage.setItem(ezStorageKey(trade, userId), JSON.stringify({ version: 1, trade, draft, step: Math.min(step, LICENSE_STEP), savedAt } satisfies EzSaved));
    return { ok: true, savedAt };
  } catch { return { ok: false, error: "This browser refused to save your practice draft (storage may be full or blocked). Download it to keep a copy." }; }
}

export const ezGuideKey = (trade: Trade, userId?: string | null) => `onestoppgh-ez-${trade}-guide-chat-v1:${userId ? `user:${userId}` : "guest"}`;
