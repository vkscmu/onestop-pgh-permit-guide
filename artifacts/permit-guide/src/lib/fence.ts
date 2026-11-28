// Generic building practice workflow. Fence was the example used in the captured
// reference (generated-artifacts/fence-reference). Nothing here is official.

export const STRUCTURE_TYPES = ["Commercial/Mixed Use/Other", "Residential - Single Family", "Residential - Two-Family"] as const;
export const WORK_TYPES = ["Existing (alteration/addition)", "New Construction"] as const;
export const SCOPES = ["House", "Site Work", "Other New"] as const;
export const YES_NO = ["Yes", "No"] as const;
export const ACCESSORIES = [
  "Awning", "Chicken Coop", "Deck (Uncovered)", "Deck/Porch Repair", "Fence", "Greenhouse", "Parking", "Play Structure",
  "Pool", "Porch/Covered Deck", "Retaining Wall", "Shed", "Sidewalk/Driveway", "Other Element/Other Repair/Demolition",
] as const;
export const FENCE_HEIGHTS = ["<= 6 Feet", "> 6 Feet"] as const;
export const SITE_WORK_TYPES = [
  "Construction of Private Roadway", "Grading/Earth Disturbance", "Impermeable/Semipermeable Surfacing",
  "Landslide Remediation", "Removal of Vegetation", "Surface Mining",
] as const;
export const STATES = ["AK","AL","AR","AZ","CA","CO","CT","DC","DE","FL","GA","HI","IA","ID","IL","IN","KS","KY","LA","MA","MD","ME","MI","MN","MO","MS","MT","NC","ND","NE","NH","NJ","NM","NV","NY","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VA","VT","WA","WI","WV","WY"] as const;

export const CAPTURED_PARCEL = { parcelNumber: "0053-B-00050-0000-00", address: "5135 MARGARET MORRISON ST", netAcres: "19.3916" } as const;
// Observed list contained "5000 FORBES AVE, Pittsburgh, PA 15213-" twice; deduped here.
export const CMU_DISPLAY_ADDRESSES = Array.from(new Set([
  "100 TECH ST, Pittsburgh, PA 15213-", "121 TECH ST, Pittsburgh, PA 15213-", "4910 FORBES AVE, Pittsburgh, PA 15213-",
  "4964 MARGARET MORRISON ST, Pittsburgh, PA 15213-", "4980 MARGARET MORRISON ST, Pittsburgh, PA 15213-",
  "5000 FORBES AVE, Pittsburgh, PA 15213-", "5032 FORBES AVE, Pittsburgh, PA 15213-", "5032 FORBES AVE, Pittsburgh, PA 15289-",
  "5060 FORBES AVE, Pittsburgh, PA 15213-", "5135 MARGARET MORRISON ST, Pittsburgh, PA 15213-", "5000 FORBES AVE, Pittsburgh, PA 15213-",
]));

export const DOC_TYPES: Record<string, string[]> = {
  "Application Documents": ["Certificate of Occupancy", "Supplemental/Amended Doc/Dwg"],
  "Construction Drawings": ["Plans / Entire Set", "General / Index", "Site", "Elevations / Sections", "Details", "Schedules"],
  "DOMI Intake Form": ["Scoping Form"],
  "Exterior Building Renderings with elevations": ["Base flood elevation"],
  "Pre-Application Site Plan": ["Pre-Application Site Plan"],
  "Preliminary or Design Development Drawings": ["Code Summary", "Basic floor plans and elevations", "Life safety plans"],
  "Project Narrative": ["Project Narrative"],
  "Scaled Site Plan (required)": ["Scaled Site Plan (required)"],
  "Stamped Site Plan": ["Stamped Site Plan", "Other"],
  "Transportation Demand Management (TDM) Plan": ["TDM Plan"],
  "Zoning Map": ["Zoning Map"],
};
export const docCategory = (parent: string, child: string) => `${parent} / ${child}`;
export const SITE_PLAN_CATEGORY = docCategory("Scaled Site Plan (required)", "Scaled Site Plan (required)");
export const ALL_DOC_CATEGORIES = Object.entries(DOC_TYPES).flatMap(([p, cs]) => cs.map(c => docCategory(p, c)));

export const ATTESTATION = "ATTESTATION: I am the owner of the property, or an authorized agent of the owner, for which this application is filed. If an agent, I certify that I have been authorized by the owner to complete this application on their behalf. I certify that the information provided as part of this application is correct. I understand that providing inaccurate or incomplete information may result in a delayed permit approval or the cancellation of my permit application.";
export const LEAD_ATTESTATION = "I have read the Environmental Protection Agency's (EPAs) information about lead, and I understand that there are risks to performing activities that may disturb a painted interior surface or exterior surface of a building, or a portion of a building that was built before 1978 and used as a residential dwelling or a child-occupied facility. I have read the EPA's Lead-Safe work practices guidance to reduce exposure.";
export const EPA_LEAD_URL = "https://www.epa.gov/lead/lead-safe-certified-guide-renovate-right";
export const OBSERVED_FEE = { description: "Residential Zoning Review Fee", total: 50, outstanding: 50 };
export const SITE_PLAN_GUIDANCE = "A scaled plan showing property lines, dimensions, and existing and proposed structures. The captured portal instructions say it can be prepared by anyone.";

export const FENCE_STEPS = [
  { id: "start", title: "Getting Started" },
  { id: "project", title: "Project Information" },
  { id: "application", title: "Application Information" },
  { id: "location", title: "Location" },
  { id: "documents", title: "Documents" },
  { id: "finish", title: "Finish" },
] as const;
export const FINISH_STEP = 5;

export interface CoApplicant { id: string; name: string; email: string }
export interface ParcelRow { parcelNumber: string; address: string; netAcres: string; source: "captured-example" | "county" }

export interface FenceDraft {
  structureType: string; workType: string; description: string; value: string; parentNumber: string;
  scope: string[]; proposedUse: string; multipleUnits: string; accessories: string[]; fenceHeight: string;
  curbCut: string; landDisturbance: string; impervious: string; siteWorkType: string;
  coApplicants: CoApplicant[]; lessee: boolean; lesseeName: string; lesseeAddress: string; lesseeCity: string; lesseeState: string; lesseeZip: string;
  parcelSearch: string; parcel: ParcelRow | null; displayAddress: string; specificLocation: string;
  attest: boolean; leadAttest: boolean; demoNumber: string;
}

export const EMPTY_FENCE: FenceDraft = {
  structureType: "", workType: "", description: "", value: "", parentNumber: "",
  scope: [], proposedUse: "", multipleUnits: "", accessories: [], fenceHeight: "",
  curbCut: "", landDisturbance: "", impervious: "", siteWorkType: "",
  coApplicants: [], lessee: false, lesseeName: "", lesseeAddress: "", lesseeCity: "", lesseeState: "", lesseeZip: "",
  parcelSearch: "", parcel: null, displayAddress: "", specificLocation: "",
  attest: false, leadAttest: false, demoNumber: "",
};

export const CAPTURED_SAMPLE: FenceDraft = {
  ...EMPTY_FENCE,
  structureType: "Residential - Single Family", workType: "New Construction",
  description: "DEMO ONLY: privacy fence accessory to an illustrative single-family dwelling; no actual work proposed at CMU.",
  value: "3000", scope: ["Other New"], multipleUnits: "No",
  proposedUse: "DEMO ONLY: privacy fence accessory to an illustrative single-family dwelling; no actual work proposed at CMU.",
  accessories: ["Fence"], fenceHeight: "<= 6 Feet",
  coApplicants: [{ id: "demo-1", name: "Rowan Fictional (DEMO ONLY)", email: "rowan.fictional@example.com" }],
  parcelSearch: "5135 MARGARET MORRISON ST", parcel: { ...CAPTURED_PARCEL, source: "captured-example" },
  displayAddress: "5000 FORBES AVE, Pittsburgh, PA 15213-",
  specificLocation: "DEMO ONLY: illustrative rear-yard fence line. Not a real project.",
};

/** Answers revealed by Project Information that depend on Structure/Work Type. */
export const DEPENDENT_KEYS = ["scope", "proposedUse", "multipleUnits", "accessories", "fenceHeight", "curbCut", "landDisturbance", "impervious", "siteWorkType"] as const;
export const hasDependentAnswers = (d: FenceDraft) => DEPENDENT_KEYS.some(k => { const v = d[k]; return Array.isArray(v) ? v.length > 0 : !!v; });
export const resetDependents = (d: FenceDraft): FenceDraft => ({ ...d, ...Object.fromEntries(DEPENDENT_KEYS.map(k => [k, Array.isArray(EMPTY_FENCE[k]) ? [] : ""])) } as FenceDraft);

export const showAccessories = (d: FenceDraft) => d.scope.includes("Other New");
export const showFenceHeight = (d: FenceDraft) => showAccessories(d) && d.accessories.includes("Fence");
export const showSiteWork = (d: FenceDraft) => d.scope.includes("Site Work");

export const onCapturedPath = (d: FenceDraft) =>
  d.structureType === "Residential - Single Family" && d.workType === "New Construction" && showFenceHeight(d);

export interface Missing { key: string; label: string; step: number }
export function missingFence(d: FenceDraft): Missing[] {
  const m: Missing[] = [];
  const need = (ok: boolean, key: string, label: string, step: number) => { if (!ok) m.push({ key, label, step }); };
  need(!!d.structureType, "structureType", "Structure Type", 0);
  need(!!d.workType, "workType", "Work Type", 0);
  need(d.scope.length > 0, "scope", "Scope of Work", 1);
  need(!!d.proposedUse.trim(), "proposedUse", "Describe the Proposed Use", 1);
  need(!!d.multipleUnits, "multipleUnits", "Includes Multiple Detached Dwelling Units", 1);
  if (showFenceHeight(d)) need(!!d.fenceHeight, "fenceHeight", "What is the fence height?", 1);
  if (showSiteWork(d)) {
    need(!!d.curbCut.trim(), "curbCut", "Curb Cut Needed?", 1);
    need(!!d.landDisturbance.trim(), "landDisturbance", "Land Disturbance?", 1);
    need(!!d.impervious.trim(), "impervious", "Impervious Surface?", 1);
  }
  if (d.lessee) need(!!d.lesseeState, "lesseeState", "Lessee State", 2);
  need(!!d.displayAddress, "displayAddress", "Display Address", 3);
  return m;
}

export const isReadySitePlan = (doc: { category: string; workflow?: string }) => doc.category === SITE_PLAN_CATEGORY && (doc.workflow ?? "fence") === "fence";
/** Fence path requires an uploaded Scaled Site Plan before Finish. Off-path requirements were not observed. */
export function finishBlocked(d: FenceDraft, docs: { category: string; workflow?: string }[]): string | null {
  if (!onCapturedPath(d)) return null;
  return docs.some(isReadySitePlan) ? null : "Upload a file typed as Scaled Site Plan before opening Finish. This matches the captured fence path.";
}

// ---- Browser-only storage, isolated per account and separate from ROW ----
export const FENCE_STORAGE_PREFIX = "onestoppgh-fence-draft-v1";
export const fenceStorageKey = (userId?: string | null) => `${FENCE_STORAGE_PREFIX}:${userId ? `user:${userId}` : "guest"}`;
export interface FenceSaved { version: 1; draft: FenceDraft; step: number; savedAt: string }

const str = (v: unknown) => typeof v === "string" ? v : "";
const arr = (v: unknown, allowed: readonly string[]) => Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && allowed.includes(x)) : [];
export function sanitizeFence(raw: unknown): FenceDraft {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const p = r.parcel as Record<string, unknown> | null | undefined;
  return {
    ...EMPTY_FENCE,
    ...Object.fromEntries(Object.keys(EMPTY_FENCE).filter(k => typeof EMPTY_FENCE[k as keyof FenceDraft] === "string").map(k => [k, str(r[k])])),
    scope: arr(r.scope, SCOPES), accessories: arr(r.accessories, ACCESSORIES),
    lessee: r.lessee === true, attest: r.attest === true, leadAttest: r.leadAttest === true,
    coApplicants: Array.isArray(r.coApplicants) ? r.coApplicants.filter(c => c && typeof c === "object").map((c, i) => ({ id: str((c as CoApplicant).id) || `co-${i}`, name: str((c as CoApplicant).name), email: str((c as CoApplicant).email) })) : [],
    parcel: p && typeof p === "object" && str(p.parcelNumber) ? { parcelNumber: str(p.parcelNumber), address: str(p.address), netAcres: str(p.netAcres), source: p.source === "county" ? "county" : "captured-example" } : null,
  };
}
export function loadFence(userId?: string | null): { saved: FenceSaved | null; error: string | null } {
  try {
    const raw = localStorage.getItem(fenceStorageKey(userId));
    if (!raw) return { saved: null, error: null };
    const parsed = JSON.parse(raw) as Partial<FenceSaved>;
    if (parsed.version !== 1) return { saved: null, error: "A saved building draft uses an unknown format and was not loaded." };
    const step = typeof parsed.step === "number" && Number.isInteger(parsed.step) && parsed.step >= 0 && parsed.step <= FINISH_STEP ? parsed.step : 0;
    return { saved: { version: 1, draft: sanitizeFence(parsed.draft), step, savedAt: str(parsed.savedAt) }, error: null };
  } catch { return { saved: null, error: "Your saved building draft could not be read from this browser." }; }
}
export function saveFence(userId: string | null | undefined, draft: FenceDraft, step: number): { ok: true; savedAt: string } | { ok: false; error: string } {
  const savedAt = new Date().toISOString();
  try {
    localStorage.setItem(fenceStorageKey(userId), JSON.stringify({ version: 1, draft, step, savedAt } satisfies FenceSaved));
    return { ok: true, savedAt };
  } catch { return { ok: false, error: "This browser refused to save (storage full or private mode). Download a copy to keep your answers." }; }
}

export function fenceContext(d: FenceDraft, step: number, field?: string): Record<string, string> {
  const c: Record<string, string> = {
    step: FENCE_STEPS[step]?.title ?? "", structureType: d.structureType, workType: d.workType,
    scope: d.scope.join(", "), accessories: d.accessories.join(", "), fenceHeight: d.fenceHeight,
    onCapturedFencePath: onCapturedPath(d) ? "yes" : "no", displayAddress: d.displayAddress,
    parcel: d.parcel ? `${d.parcel.parcelNumber} (${d.parcel.source})` : "",
    description: d.description,
    proposedUse: d.proposedUse,
    constructionValue: d.value,
    multipleUnits: d.multipleUnits,
    lesseeIncluded: d.lessee ? "yes" : "no",
    currentFieldValue: field ? ({
      "Describe the Proposed Work": d.description,
      "Describe the Proposed Use": d.proposedUse,
      "What is the Value of the Construction?": d.value,
      "Applicant Specific Location": d.specificLocation,
      "Building and Development Application Parent Number": d.parentNumber,
    } as Record<string, string>)[field] ?? "" : "",
  };
  if (field) c.field = field;
  return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.slice(0, 500)]));
}
