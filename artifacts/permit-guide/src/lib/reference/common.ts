import { PORTAL_URL } from "@/lib/intake";
import type { AttachmentInput, DocumentListStatus, ReferenceField, ReferencePacket, ReferenceValue } from "./types";

export const IMPORT_NOTE = "City import compatibility is not confirmed. Upload this JSON or PDF only if the official portal accepts that file type. These files do not submit an application.";
export const PRIVACY_NOTE = "These files contain the answers you entered and may contain personal information. Store and share them carefully. Uploaded file contents, account IDs, private storage paths and signed download links are not included.";
export const referenceHeading = (packet: ReferencePacket) =>
  `${packet.simulator.title}${packet.projectName ? ` — Project: ${packet.projectName}` : ""}`;
export const field = (key: string, label: string, value: ReferenceValue, note?: string, source: ReferenceField["source"] = "resident"): ReferenceField =>
  ({ key, label, value, source, ...(note ? { note } : {}) });

export function basePacket(
  id: ReferencePacket["simulator"]["id"], title: string, documents: readonly AttachmentInput[] = [],
  documentsStatus: DocumentListStatus = "loaded",
): ReferencePacket {
  const warnings = [
    "PRACTICE REFERENCE - NOT SUBMITTED. Copy applicable answers into the official portal and verify its current requirements. This is not an official application, approval or fee quote.",
    IMPORT_NOTE, PRIVACY_NOTE,
  ];
  if (documentsStatus === "loading" || documentsStatus === "unavailable") {
    warnings.push("The attachment list is not confirmed current. Any attachment metadata below may be incomplete or from the last successful load. Download supporting files separately.");
  }
  return {
    schemaVersion: "1.0", kind: "onestoppgh-practice-reference", simulator: { id, title },
    generatedAt: new Date().toISOString(), officialPortal: PORTAL_URL,
    submission: { submitted: false, paid: false, licensesVerified: false },
    importCompatibility: { status: "unverified", note: IMPORT_NOTE },
    review: { incomplete: true, issues: [] }, warnings, sections: [], documentsStatus,
    attachments: documents.filter(d => !d.workflow || d.workflow === id).map(d => ({
      name: d.name, sizeBytes: d.size, documentType: d.category, comments: d.comments ?? "", verified: false as const,
    })),
  };
}

export function displayValue(value: ReferenceValue): string {
  if (value === null || (typeof value === "string" && !value.trim())) return "Not provided";
  if (typeof value === "boolean") return value ? "Checked (practice only; not verified)" : "Unchecked";
  if (Array.isArray(value)) return value.length ? value.join("\n") : "None selected";
  return String(value);
}
