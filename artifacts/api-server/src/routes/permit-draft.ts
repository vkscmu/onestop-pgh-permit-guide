import { Router, type IRouter } from "express";
import { and, eq, sql } from "drizzle-orm";
import { db, permitDraftsTable as drafts } from "@workspace/db";
import { SavePermitDraftBody, GetPermitDraftResponse } from "@workspace/api-zod";

const router: IRouter = Router();
router.use("/permit-draft", (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Sign in to save or resume your draft." }); return; }
  if (req.method !== "GET" && req.get("X-Requested-With") !== "permit-guide") {
    res.status(403).json({ error: "Please save from the permit guide." }); return;
  }
  next();
});

router.get("/permit-draft", async (req, res) => {
  const [draft] = await db.select().from(drafts).where(eq(drafts.ownerId, req.user!.id));
  res.json(GetPermitDraftResponse.parse({
    revision: draft?.revision ?? 0, snapshot: draft?.snapshot ?? null,
    updatedAt: draft?.updatedAt?.toISOString() ?? null,
  }));
});

router.put("/permit-draft", async (req, res) => {
  const parsed = SavePermitDraftBody.safeParse(req.body);
  if (!parsed.success || JSON.stringify(req.body).length > 20000) {
    res.status(400).json({ error: "This draft could not be saved. Download a copy and check the answers." }); return;
  }
  const { revision, snapshot } = parsed.data;
  await db.insert(drafts).values({ ownerId: req.user!.id }).onConflictDoNothing();
  // Compare-and-swap is atomic: another tab/device cannot silently overwrite a newer draft.
  const [saved] = await db.update(drafts).set({
    snapshot, revision: sql`${drafts.revision} + 1`, updatedAt: new Date(),
  }).where(and(eq(drafts.ownerId, req.user!.id), eq(drafts.revision, revision))).returning();
  if (!saved) { res.status(409).json({ error: "A newer draft was saved elsewhere. Choose which version to keep." }); return; }
  res.json(GetPermitDraftResponse.parse({
    revision: saved.revision, updatedAt: saved.updatedAt!.toISOString(), snapshot: saved.snapshot,
  }));
});
export default router;
