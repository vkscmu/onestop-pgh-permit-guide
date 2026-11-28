import type { WorkflowId } from "@workspace/permit-workflows";

export type ReferenceValue = string | number | boolean | string[] | null;
export type DocumentListStatus = "loaded" | "loading" | "unavailable" | "guest" | "not-applicable";
export interface ReferenceField {
  key: string;
  label: string;
  value: ReferenceValue;
  source: "resident" | "portal-default" | "practice" | "county" | "account";
  note?: string;
}
export interface ReferenceSection { title: string; fields: ReferenceField[] }
export interface AttachmentInput { name: string; size: number; category: string; comments?: string; workflow?: string }
export interface ReferencePacket {
  schemaVersion: "1.0";
  kind: "onestoppgh-practice-reference";
  simulator: { id: "fence" | "right-of-way" | "ez-mechanical" | "ez-electrical" | WorkflowId; title: string };
  generatedAt: string;
  projectName?: string;
  officialPortal: string;
  submission: { submitted: false; paid: false; licensesVerified: false };
  importCompatibility: { status: "unverified"; note: string };
  review: { incomplete: boolean; issues: string[] };
  warnings: string[];
  sections: ReferenceSection[];
  documentsStatus: DocumentListStatus;
  attachments: { name: string; sizeBytes: number; documentType: string; comments: string; verified: false }[];
}
