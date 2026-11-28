import { randomUUID } from "node:crypto";
import { ObjectStorageService, ObjectNotFoundError } from "./objectStorage";
import { setObjectAclPolicy } from "./objectAcl";
import type { PermitDocument } from "@workspace/db";

export const storage = new ObjectStorageService();
export const MAX_BYTES = 10 * 1024 * 1024;
export function validFileName(name: string, type: string) {
  if (!name.trim() || /[\\/\x00-\x1f\x7f]/.test(name)) return false;
  return type === "application/pdf" ? /\.pdf$/i.test(name)
    : type === "image/png" ? /\.png$/i.test(name)
    : type === "image/jpeg" && /\.jpe?g$/i.test(name);
}
export function matchesSignature(bytes: Buffer, type: string) {
  if (type === "application/pdf") return bytes.subarray(0, 5).toString() === "%PDF-";
  if (type === "image/png") return bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  return type === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
}
export class InvalidDocument extends Error {}

/** Copy the validated generation to a new private key: a still-valid PUT URL
 * must never be able to replace bytes that have already passed validation. */
export async function finalizeFile(doc: PermitDocument) {
  let source;
  try { source = await storage.getObjectEntityFile(doc.uploadPath); }
  catch (e) { if (e instanceof ObjectNotFoundError) throw new InvalidDocument("Upload not found. Choose the file again to retry."); throw e; }
  const [meta] = await source.getMetadata();
  if (Number(meta.size) !== doc.size || Number(meta.size) > MAX_BYTES || meta.contentType !== doc.contentType)
    throw new InvalidDocument("Uploaded size or file type did not match. Choose a PDF, JPEG, or PNG up to 10 MB.");
  const pinned = source.bucket.file(source.name, { generation: meta.generation });
  const [signature] = await pinned.download({ start: 0, end: 15 });
  if (!matchesSignature(signature, doc.contentType)) throw new InvalidDocument("File contents do not match the selected type. Use a valid PDF, JPEG, or PNG.");
  const suffix = `-ready-${randomUUID()}`;
  const destination = source.bucket.file(source.name + suffix);
  try {
    await pinned.copy(destination, { preconditionOpts: { ifGenerationMatch: 0 } });
    await setObjectAclPolicy(destination, { owner: doc.ownerId, visibility: "private" });
    await destination.setMetadata({ cacheControl: "private, no-store" });
  } catch (e) { await destination.delete({ ignoreNotFound: true }).catch(() => {}); throw e; }
  return doc.uploadPath + suffix;
}
export async function removeObject(path: string) {
  try { const file = await storage.getObjectEntityFile(path); await file.delete({ ignoreNotFound: true }); }
  catch (e) { if (!(e instanceof ObjectNotFoundError)) throw e; }
}
export function publicDocument(doc: PermitDocument) {
  const { id, draftId, name, size, contentType, category, comments, workflow, createdAt } = doc;
  return { id, draftId, name, size, contentType, category, comments, workflow, createdAt: createdAt.toISOString() };
}
