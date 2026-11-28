import { Router, type IRouter } from "express";
import { and, eq, sql, asc } from "drizzle-orm";
import { db, permitDraftsTable as drafts } from "@workspace/db";
import {
  SavePermitDraftBody, GetPermitDraftResponse, GetPermitDraftQueryParams, SavePermitDraftQueryParams,
  CreatePermitDraftBody, CreatePermitDraftResponse, ListPermitDraftsResponse,
  RenamePermitDraftBody, RenamePermitDraftParams, RenamePermitDraftResponse,
} from "@workspace/api-zod";
import { defaultProject, ownedProject, projectSummary } from "../lib/permit-projects";

const router: IRouter = Router();
router.use(["/permit-draft", "/permit-drafts"], (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Sign in to save or resume your draft." }); return; }
  if (req.method !== "GET" && req.get("X-Requested-With") !== "permit-guide") {
    res.status(403).json({ error: "Please save from the permit guide." }); return;
  }
  next();
});

router.get("/permit-drafts", async (req, res): Promise<void> => {
  await defaultProject(req.user!.id);
  const rows = await db.select().from(drafts).where(eq(drafts.ownerId, req.user!.id)).orderBy(asc(drafts.name), asc(drafts.id));
  res.json(ListPermitDraftsResponse.parse(rows.map(projectSummary)));
});

router.post("/permit-drafts", async (req, res): Promise<void> => {
  const body = CreatePermitDraftBody.safeParse(req.body);
  if (!body.success || !body.data.name.trim()) {
    res.status(400).json({ error: "Give this project a name between 1 and 100 characters." }); return;
  }
  await defaultProject(req.user!.id);
  const [draft] = await db.insert(drafts).values({ ownerId: req.user!.id, name: body.data.name.trim() }).returning();
  res.status(201).json(CreatePermitDraftResponse.parse(projectSummary(draft)));
});

router.patch("/permit-drafts/:id", async (req, res): Promise<void> => {
  const params = RenamePermitDraftParams.safeParse(req.params);
  const body = RenamePermitDraftBody.safeParse(req.body);
  if (!params.success || !body.success || !body.data.name.trim()) {
    res.status(400).json({ error: "Give this project a name between 1 and 100 characters." }); return;
  }
  const existing = await ownedProject(req.user!.id, params.data.id);
  if (!existing) { res.status(404).json({ error: "Project not found." }); return; }
  const [saved] = await db.update(drafts).set({
    name: body.data.name.trim(), revision: sql`${drafts.revision} + 1`, updatedAt: new Date(),
  }).where(and(eq(drafts.id, existing.id), eq(drafts.ownerId, req.user!.id), eq(drafts.revision, body.data.revision))).returning();
  if (!saved) { res.status(409).json({ error: "This project changed elsewhere. Reload before renaming." }); return; }
  res.json(RenamePermitDraftResponse.parse(projectSummary(saved)));
});

router.get("/permit-draft", async (req, res): Promise<void> => {
  const query = GetPermitDraftQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: "Invalid project ID." }); return; }
  const draft = await ownedProject(req.user!.id, query.data.draftId);
  if (!draft) { res.status(404).json({ error: "Project not found." }); return; }
  res.json(GetPermitDraftResponse.parse({
    revision: draft?.revision ?? 0, snapshot: draft?.snapshot ?? null,
    updatedAt: draft?.updatedAt?.toISOString() ?? null,
  }));
});

router.put("/permit-draft", async (req, res): Promise<void> => {
  const parsed = SavePermitDraftBody.safeParse(req.body);
  const query = SavePermitDraftQueryParams.safeParse(req.query);
  if (!query.success || !parsed.success || JSON.stringify(req.body).length > 20000) {
    res.status(400).json({ error: "This draft could not be saved. Download a copy and check the answers." }); return;
  }
  const { revision, snapshot } = parsed.data;
  const draft = await ownedProject(req.user!.id, query.data.draftId);
  if (!draft) { res.status(404).json({ error: "Project not found." }); return; }
  // Compare-and-swap is atomic: another tab/device cannot silently overwrite a newer draft.
  const [saved] = await db.update(drafts).set({
    snapshot, revision: sql`${drafts.revision} + 1`, updatedAt: new Date(),
  }).where(and(eq(drafts.id, draft.id), eq(drafts.ownerId, req.user!.id), eq(drafts.revision, revision))).returning();
  if (!saved) { res.status(409).json({ error: "A newer draft was saved elsewhere. Choose which version to keep." }); return; }
  res.json(GetPermitDraftResponse.parse({
    revision: saved.revision, updatedAt: saved.updatedAt!.toISOString(), snapshot: saved.snapshot,
  }));
});
export default router;
