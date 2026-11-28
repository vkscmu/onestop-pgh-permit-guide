import { Router, type IRouter } from "express";
import { and, eq, sql } from "drizzle-orm";
import { db, permitDraftsTable as drafts } from "@workspace/db";
import {
  GetWorkflowDraftParams, GetWorkflowDraftQueryParams, GetWorkflowDraftResponse,
  SaveWorkflowDraftParams, SaveWorkflowDraftQueryParams, SaveWorkflowDraftBody, SaveWorkflowDraftResponse,
} from "@workspace/api-zod";
import { WORKFLOWS, validWorkflowDraft, type WorkflowId } from "@workspace/permit-workflows";

const router: IRouter = Router();
router.use("/workflow-drafts", (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Sign in to save or resume your project." }); return; }
  if (req.method !== "GET" && req.get("X-Requested-With") !== "permit-guide") {
    res.status(403).json({ error: "Save from the permit guide." }); return;
  }
  next();
});
const empty = { revision: 0, draft: null, updatedAt: null };
router.get("/workflow-drafts/:workflow", async (req, res): Promise<void> => {
  const params = GetWorkflowDraftParams.safeParse(req.params);
  const query = GetWorkflowDraftQueryParams.safeParse(req.query);
  if (!params.success || !query.success) { res.status(400).json({ error: "Choose a valid workflow and project." }); return; }
  const [project] = await db.select().from(drafts).where(and(eq(drafts.id, query.data.draftId), eq(drafts.ownerId, req.user!.id)));
  if (!project) { res.status(404).json({ error: "Project not found." }); return; }
  const snapshots = project.workflowSnapshots as Record<string, unknown>;
  res.json(GetWorkflowDraftResponse.parse(snapshots[params.data.workflow] ?? empty));
});
router.put("/workflow-drafts/:workflow", async (req, res): Promise<void> => {
  const params = SaveWorkflowDraftParams.safeParse(req.params);
  const query = SaveWorkflowDraftQueryParams.safeParse(req.query);
  const body = SaveWorkflowDraftBody.safeParse(req.body);
  if (!params.success || !query.success || !body.success || JSON.stringify(req.body).length > 50_000
      || !validWorkflowDraft(WORKFLOWS[params.data.workflow as WorkflowId], body.data.draft)) {
    res.status(400).json({ error: "The answers do not match this application. Your saved draft was not changed." }); return;
  }
  const result = await db.transaction(async tx => {
    const [project] = await tx.select().from(drafts).where(and(eq(drafts.id, query.data.draftId), eq(drafts.ownerId, req.user!.id))).for("update");
    if (!project) return { status: 404 as const };
    const snapshots = project.workflowSnapshots as Record<string, unknown>;
    const previous = GetWorkflowDraftResponse.parse(snapshots[params.data.workflow] ?? empty);
    if (previous.revision !== body.data.revision) return { status: 409 as const };
    const now = new Date();
    const saved = { revision: previous.revision + 1, draft: body.data.draft, updatedAt: now.toISOString() };
    await tx.update(drafts).set({
      workflowSnapshots: { ...snapshots, [params.data.workflow]: saved },
      revision: sql`${drafts.revision} + 1`, updatedAt: now,
    }).where(and(eq(drafts.id, project.id), eq(drafts.ownerId, req.user!.id)));
    return { status: 200 as const, saved };
  });
  if (result.status !== 200) {
    res.status(result.status).json({ error: result.status === 404 ? "Project not found." : "Newer answers were saved elsewhere. Reload that version before choosing what to save." });
    return;
  }
  res.json(SaveWorkflowDraftResponse.parse(result.saved));
});
export default router;
