// Explicit integration check: writes one tiny fictional document, then removes it.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { storage, finalizeFile, removeObject } from "../src/lib/document-files";
import { logger } from "../src/lib/logger";

const bytes = Buffer.from("%PDF-1.4\n% Fictional permit-storage smoke test\n%%EOF\n");
const uploadUrl = await storage.getObjectEntityUploadURL();
const uploadPath = storage.normalizeObjectEntityPath(uploadUrl);
let readyPath: string | undefined;
try {
  const put = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": "application/pdf" }, body: bytes });
  assert.equal(put.status, 200);
  const ownerId = `smoke-${randomUUID()}`;
  readyPath = await finalizeFile({
    id: randomUUID(), ownerId, draftId: randomUUID(), name: "fictional-smoke.pdf",
    contentType: "application/pdf", size: bytes.length, state: "pending",
    category: "", comments: "", workflow: "right-of-way", uploadPath, objectPath: null, createdAt: new Date(),
  });
  const file = await storage.getObjectEntityFile(readyPath);
  assert.equal(await storage.canAccessObjectEntity({ userId: ownerId, objectFile: file }), true);
  assert.equal(await storage.canAccessObjectEntity({ userId: "another-resident", objectFile: file }), false);
  const [download] = await file.download();
  assert.deepEqual(download, bytes);
  logger.info("Storage smoke check passed: upload, validation, ownership, and download");
} finally {
  if (readyPath) await removeObject(readyPath);
  await removeObject(uploadPath);
}
