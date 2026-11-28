import { Router, type IRouter } from "express";
import { and, eq, gt, or, sql, desc } from "drizzle-orm";
import { db, documentsTable as docs, permitDraftsTable as drafts } from "@workspace/db";
import {
  RequestDocumentUploadBody, RequestDocumentUploadResponse, ListDocumentsResponse,
  CompleteDocumentUploadParams, CompleteDocumentUploadResponse, DeleteDocumentParams, DownloadDocumentParams,
  UpdateDocumentMetadataParams, UpdateDocumentMetadataBody, UpdateDocumentMetadataResponse,
  ListDocumentsQueryParams,
} from "@workspace/api-zod";
import { validDocumentType } from "../lib/fence-context";
import { storage, validFileName, finalizeFile, InvalidDocument, removeObject, publicDocument } from "../lib/document-files";
import { pipeline } from "node:stream/promises";
import { ownedProject } from "../lib/permit-projects";

const router: IRouter = Router();
router.use("/documents", (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Log in to manage supporting documents." }); return; }
  // Non-simple custom header + no CORS permission protects cookie-based writes.
  if (req.method !== "GET" && req.get("X-Requested-With") !== "permit-guide") {
    res.status(403).json({ error: "Please make changes from the permit guide." }); return;
  }
  next();
});
router.get("/documents", async (req, res): Promise<void> => {
  const query = ListDocumentsQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: "Invalid project ID." }); return; }
  const draft = await ownedProject(req.user!.id, query.data.draftId);
  if (!draft) { res.status(404).json({ error: "Project not found." }); return; }
  const rows = await db.select().from(docs).where(and(eq(docs.ownerId, req.user!.id), eq(docs.draftId, draft.id), eq(docs.state, "ready"))).orderBy(desc(docs.createdAt));
  res.json(ListDocumentsResponse.parse(rows.map(publicDocument)));
});
router.post("/documents", async (req, res): Promise<void> => {
  const parsed = RequestDocumentUploadBody.safeParse(req.body);
  if (!parsed.success || !validFileName(parsed.data.name, parsed.data.contentType)
    || !validDocumentType(parsed.data.category, parsed.data.workflow ?? "right-of-way")) {
    res.status(400).json({ error: "Choose a PDF, JPEG, or PNG with a matching filename, up to 10 MB (not empty)." }); return;
  }
  const ownerId = req.user!.id;
  const draft = await ownedProject(ownerId, parsed.data.draftId);
  if (!draft) { res.status(404).json({ error: "Project not found." }); return; }
  const reservation = await db.transaction(async tx => {
    await tx.select().from(drafts).where(eq(drafts.id, draft.id)).for("update");
    const recent = new Date(Date.now() - 15 * 60_000);
    const [{ count }] = await tx.select({ count: sql<number>`count(*)::int` }).from(docs)
      .where(and(eq(docs.draftId, draft.id), or(eq(docs.state, "ready"), gt(docs.createdAt, recent))));
    if (count >= 10) return null;
    const uploadUrl = await storage.getObjectEntityUploadURL();
    const [row] = await tx.insert(docs).values({
      ...parsed.data, ownerId, draftId: draft.id, uploadPath: storage.normalizeObjectEntityPath(uploadUrl),
    }).returning();
    return { id: row.id, uploadUrl };
  });
  if (!reservation) { res.status(409).json({ error: "This draft has ten files or uploads in progress. Remove a file or wait 15 minutes for an interrupted upload to expire." }); return; }
  res.status(201).json(RequestDocumentUploadResponse.parse(reservation));
});
router.patch("/documents/:id", async (req, res): Promise<void> => {
  const params = UpdateDocumentMetadataParams.safeParse(req.params);
  const body = UpdateDocumentMetadataBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Choose a document type and keep comments under 2,001 characters." }); return;
  }
  const [doc] = await db.select().from(docs).where(and(
    eq(docs.id, params.data.id), eq(docs.ownerId, req.user!.id), eq(docs.state, "ready"),
  ));
  if (!doc) { res.status(404).json({ error: "Document not found." }); return; }
  if (!validDocumentType(body.data.category, doc.workflow)) {
    res.status(400).json({ error: "Choose a document type from this application's list." }); return;
  }
  const [saved] = await db.update(docs).set(body.data).where(and(
    eq(docs.id, doc.id), eq(docs.ownerId, req.user!.id), eq(docs.state, "ready"),
  )).returning();
  if (!saved) { res.status(404).json({ error: "Document not found." }); return; }
  res.json(UpdateDocumentMetadataResponse.parse(publicDocument(saved)));
});
router.post("/documents/:id/complete", async (req, res): Promise<void> => {
  const params = CompleteDocumentUploadParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid document ID." }); return; }
  // Resolve with the global DB before holding a transaction's connection.
  // Requesting another pool connection inside a transaction can deadlock.
  const [pendingDoc] = await db.select().from(docs).where(and(eq(docs.id, params.data.id), eq(docs.ownerId, req.user!.id)));
  if (!pendingDoc) { res.status(404).json({ error: "Document not found." }); return; }
  try {
    const row = await db.transaction(async tx => {
      // Lock the document's actual project, not an arbitrary draft for this owner.
      await tx.select().from(drafts).where(and(eq(drafts.id, pendingDoc.draftId), eq(drafts.ownerId, req.user!.id))).for("update");
      const [doc] = await tx.select().from(docs).where(and(eq(docs.id, params.data.id), eq(docs.ownerId, req.user!.id))).for("update");
      if (!doc) return null;
      if (doc.state === "ready") return doc;
      if (Date.now() - doc.createdAt.getTime() > 15 * 60_000) throw new InvalidDocument("Upload expired. Remove it and choose the file again.");
      const objectPath = await finalizeFile(doc);
      try {
        const [ready] = await tx.update(docs).set({ objectPath, state: "ready" }).where(eq(docs.id, doc.id)).returning();
        return ready;
      } catch (e) { await removeObject(objectPath).catch(() => {}); throw e; }
    });
    if (!row) { res.status(404).json({ error: "Document not found." }); return; }
    // Best-effort cleanup of staging; the retained object is independent.
    await removeObject(row.uploadPath).catch(() => req.log.warn("Staging document cleanup deferred"));
    res.json(CompleteDocumentUploadResponse.parse(publicDocument(row)));
  } catch (e) {
    if (e instanceof InvalidDocument) { res.status(422).json({ error: e.message }); return; }
    throw e;
  }
});
router.get("/documents/:id/download", async (req, res): Promise<void> => {
  const params = DownloadDocumentParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid document ID." }); return; }
  const [doc] = await db.select().from(docs).where(and(eq(docs.id, params.data.id), eq(docs.ownerId, req.user!.id), eq(docs.state, "ready")));
  if (!doc?.objectPath) { res.status(404).json({ error: "Document not found." }); return; }
  const file = await storage.getObjectEntityFile(doc.objectPath);
  if (!await storage.canAccessObjectEntity({ userId: req.user!.id, objectFile: file })) {
    res.status(404).json({ error: "Document not found." }); return;
  }
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", "application/octet-stream");
  res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(doc.name).replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16)}`)}`);
  res.setHeader("Content-Length", doc.size);
  await pipeline(file.createReadStream(), res);
});
router.delete("/documents/:id", async (req, res): Promise<void> => {
  const params = DeleteDocumentParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid document ID." }); return; }
  const removed = await db.transaction(async tx => {
    const [doc] = await tx.select().from(docs).where(and(eq(docs.id, params.data.id), eq(docs.ownerId, req.user!.id))).for("update");
    if (!doc) return false;
    if (doc.objectPath) await removeObject(doc.objectPath);
    await removeObject(doc.uploadPath);
    await tx.delete(docs).where(eq(docs.id, doc.id));
    return true;
  });
  if (!removed) { res.status(404).json({ error: "Document not found." }); return; }
  res.sendStatus(204);
});
// Avoid returning SDK errors, signed URLs, or file paths to clients/logs.
router.use((error: unknown, req: import("express").Request, res: import("express").Response, next: import("express").NextFunction) => {
  req.log.error({ errorName: error instanceof Error ? error.name : "Error" }, "Document operation failed");
  if (res.headersSent) { next(error); return; }
  res.status(503).json({ error: "Document storage is unavailable. Please retry; your form and chat are unchanged." });
});
export default router;
