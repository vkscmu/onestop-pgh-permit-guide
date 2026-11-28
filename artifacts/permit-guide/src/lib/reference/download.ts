// Copied into public/fonts from the dejavu-fonts-ttf package by scripts/copy-assets.mjs.
const fonts = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/fonts`;
const fontUrl = `${fonts}/DejaVuSans.ttf`;
const fontLicenseUrl = `${fonts}/DejaVu-LICENSE.txt`;
import type { ReferencePacket } from "./types";

export const referenceFontLicenseUrl = fontLicenseUrl;
/** Bounded, portable filenames; retain a name-derived suffix when slugs collide.
 * This is a label, not an identifier or a security hash. No account/draft IDs.
 */
function projectFilenamePart(name?: string) {
  if (!name?.trim()) return "";
  const label = name.trim();
  const slug = label.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 60).replace(/-+$/g, "") || "project";
  let hash = 2166136261;
  for (const char of label) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  return `-${slug}-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}
export const referenceFilename = (packet: ReferencePacket, extension: "pdf" | "json") =>
  `onestoppgh-${packet.simulator.id === "fence" ? "ez-building" : packet.simulator.id}${projectFilenamePart(packet.projectName)}-reference-${packet.generatedAt.replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z")}.${extension}`;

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
