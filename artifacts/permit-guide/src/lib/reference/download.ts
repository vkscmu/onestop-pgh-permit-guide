import fontUrl from "dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url";
import fontLicenseUrl from "dejavu-fonts-ttf/LICENSE?url";
import type { ReferencePacket } from "./types";

export const referenceFontLicenseUrl = fontLicenseUrl;
export const referenceFilename = (packet: ReferencePacket, extension: "pdf" | "json") =>
  `onestoppgh-${packet.simulator.id === "fence" ? "ez-building" : packet.simulator.id}-reference-${packet.generatedAt.replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z")}.${extension}`;

export const referenceJson = (packet: ReferencePacket) => JSON.stringify(packet, null, 2);

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = filename;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function downloadReferenceJson(packet: ReferencePacket) {
  saveBlob(new Blob([referenceJson(packet)], { type: "application/json;charset=utf-8" }), referenceFilename(packet, "json"));
}

let fontPromise: Promise<Uint8Array> | null = null;
async function loadFont() {
  if (!fontPromise) fontPromise = fetch(fontUrl).then(async response => {
    if (!response.ok) throw new Error("The PDF font could not be loaded.");
    return new Uint8Array(await response.arrayBuffer());
  }).catch(error => { fontPromise = null; throw error; });
  return fontPromise;
}

export async function downloadReferencePdf(packet: ReferencePacket) {
  const [{ renderReferencePdf }, font] = await Promise.all([import("./pdf"), loadFont()]);
  const bytes = await renderReferencePdf(packet, font);
  saveBlob(new Blob([new Uint8Array(bytes).buffer], { type: "application/pdf" }), referenceFilename(packet, "pdf"));
}
