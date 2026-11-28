import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { db, pool, usersTable, permitDraftsTable as drafts } from "@workspace/db";
import { WORKFLOWS, WORKFLOW_IDS, emptyWorkflowDraft, validWorkflowDraft, missingAnswers, orderedSections, sourceInventory, visibleField, workflowHelpPolicy } from "@workspace/permit-workflows";
const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@workspace/integrations-openai-ai-server", () => ({ openai: { chat: { completions: { create } } } }));
import workflowRouter from "../src/routes/workflow-drafts";
import intakeRouter from "../src/routes/intake";
import documentRouter from "../src/routes/documents";
import { validDocumentType } from "../src/lib/fence-context";

const ownerIds = [`workflow-${randomUUID()}`, `workflow-${randomUUID()}`];
const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  const id = req.get("test-owner");
  if (id) req.user = { id, email: null, firstName: null, lastName: null, profileImageUrl: null };
  req.isAuthenticated = (() => !!id) as typeof req.isAuthenticated;
  req.log = { warn: vi.fn(), error: vi.fn() } as unknown as typeof req.log;
  next();
});
app.use(workflowRouter); app.use(intakeRouter); app.use(documentRouter);
beforeAll(async () => { await db.insert(usersTable).values(ownerIds.map(id => ({ id }))); });
afterAll(async () => {
  await db.delete(drafts).where(inArray(drafts.ownerId, ownerIds));
  await db.delete(usersTable).where(inArray(usersTable.id, ownerIds));
  await pool.end();
});
async function project() {
  const [p] = await db.insert(drafts).values({ ownerId: ownerIds[0], name: "Synthetic project", snapshot: { untouched: true } }).returning();
  return p;
}
const draft = () => ({ ...emptyWorkflowDraft(), answers: { description: "Fictional test work" } });
const put = (id: string, workflow = "occupancy-only", revision = 0, owner = ownerIds[0], value = draft()) =>
  request(app).put(`/workflow-drafts/${workflow}?draftId=${id}`).set("test-owner", owner).set("X-Requested-With", "permit-guide").send({ revision, draft: value });

describe("source-grounded workflow definitions", () => {
  it.each(WORKFLOW_IDS)("has independent identity, source evidence and valid empty drafts for %s", id => {
    const w = WORKFLOWS[id];
    expect(w.id).toBe(id);
    expect(sourceInventory(id).pages.length).toBeGreaterThan(2);
    expect(validWorkflowDraft(w, emptyWorkflowDraft())).toBe(true);
    expect(workflowHelpPolicy(id)).toContain(w.limitation);
    expect(workflowHelpPolicy(id)).toContain("untrusted data");
    expect(missingAnswers(w, emptyWorkflowDraft())).not.toEqual([]);
  });
  it("keeps standard and EZ evidence separate, and interior review blocked", () => {
    expect(WORKFLOWS["standard-electrical"].portalSteps.flatMap(s => s.fields).some(f => f.id === "spid")).toBe(true);
    expect(WORKFLOWS["standard-mechanical"].portalSteps.some(s => s.id === "license")).toBe(false);
    expect(WORKFLOWS["demolition-interior"].finishCaptured).toBe(false);
    expect(WORKFLOWS["demolition-interior"].portalSteps.at(-1)?.id).toBe("license");
    expect(WORKFLOWS["demolition-interior"].portalSteps.some(s => s.id === "documents")).toBe(false);
    expect(orderedSections(WORKFLOWS["occupancy-only"])[0].id).toBe("people");
    expect(WORKFLOWS["occupancy-only"].portalSteps[0].id).toBe("start");
  });
  it("only shows applicable phase and scope questions", () => {
    const fields = WORKFLOWS["pre-application"].portalSteps.flatMap(s => s.fields);
    const parent = fields.find(f => f.id === "relatedBda")!;
    const start = { structureType: "Residential - Single Family", workType: "Existing (alteration/addition)" };
    expect(visibleField(parent, { ...start, phase: "In-Progress" })).toBe(true);
    expect(visibleField(parent, { phase: "Conceptual" })).toBe(false);
    const interior = WORKFLOWS["demolition-interior"].portalSteps.flatMap(s => s.fields).find(f => f.id === "interiorTypes")!;
    expect(visibleField(interior, { ...start, scopes: ["House Interior"] })).toBe(true);
    expect(visibleField(interior, { ...start, structureType: "Commercial/Mixed Use/Other", scopes: ["House Interior"] })).toBe(false);
    expect(visibleField(interior, { scopes: ["Site Work"] })).toBe(false);
  });
  it("rejects unknown/cross-workflow fields, invalid choices, negative values and excess steps", () => {
    const w = WORKFLOWS["standard-mechanical"];
    for (const answers of [{ spid: "123" }, { workType: "pretend permit" }, { value: "-1" }, { scopes: ["Roof Mounted Solar PV Array"] }]) {
      expect(validWorkflowDraft(w, { ...emptyWorkflowDraft(), answers })).toBe(false);
    }
    expect(validWorkflowDraft(w, { ...emptyWorkflowDraft(), step: 5 })).toBe(false);
  });
  it.each(WORKFLOW_IDS)("validates only that workflow's documented file categories: %s", id => {
    for (const [parent, children] of Object.entries(WORKFLOWS[id].documentTypes)) {
      for (const child of children) expect(validDocumentType(`${parent} / ${child}`, id)).toBe(true);
    }
    expect(validDocumentType("Traffic plan", id)).toBe(false);
    expect(validDocumentType("Other", id)).toBe(false);
  });
  it("contains no captured identities, parcel menus or bookable dates in public inventories", () => {
    const text = JSON.stringify(WORKFLOW_IDS.map(sourceInventory));
    expect(text).not.toMatch(/Vincent|5000 FORBES|BDA-2026|DP-2026|Dec 2, 2026|0053/);
  });
});
describe("account workflow drafts", () => {
  it("requires sign-in, write marker, valid project and workflow", async () => {
    const p = await project();
    expect((await request(app).get(`/workflow-drafts/occupancy-only?draftId=${p.id}`)).status).toBe(401);
    expect((await request(app).put(`/workflow-drafts/occupancy-only?draftId=${p.id}`).set("test-owner", ownerIds[0]).send({ revision: 0, draft: draft() })).status).toBe(403);
    expect((await put(p.id, "invented")).status).toBe(400);
    expect((await put(p.id, "occupancy-only", 0, ownerIds[1])).status).toBe(404);
    expect((await request(app).get(`/workflow-drafts/occupancy-only?draftId=${p.id}`).set("test-owner", ownerIds[1])).status).toBe(404);
  });
  it("saves incomplete independent workflows without modifying old answers", async () => {
    const p = await project();
    expect((await put(p.id)).body.revision).toBe(1);
    expect((await put(p.id, "standard-electrical")).body.revision).toBe(1);
    const result = await request(app).get(`/workflow-drafts/occupancy-only?draftId=${p.id}`).set("test-owner", ownerIds[0]);
    expect(result.headers["cache-control"]).toContain("no-store");
    expect(result.body.draft).toEqual(draft());
    const rows = await db.select().from(drafts).where(inArray(drafts.id, [p.id]));
    expect(rows[0].snapshot).toEqual({ untouched: true });
    expect(Object.keys(rows[0].workflowSnapshots as object)).toHaveLength(2);
  });
  it("rejects cross-workflow input before writing", async () => {
    const p = await project();
    const response = await put(p.id, "standard-mechanical", 0, ownerIds[0], { ...draft(), answers: { spid: "123" } });
    expect(response.status).toBe(400);
  });
  it("allows only one simultaneous write at the same workflow revision", async () => {
    const p = await project();
    const results = await Promise.all([put(p.id), put(p.id)]);
    expect(results.map(r => r.status).sort()).toEqual([200, 409]);
  });
  it("preserves both different workflows saved concurrently and isolates projects", async () => {
    const p = await project(), other = await project();
    const results = await Promise.all([put(p.id), put(p.id, "standard-mechanical")]);
    expect(results.map(r => r.status)).toEqual([200, 200]);
    const r = await request(app).get(`/workflow-drafts/occupancy-only?draftId=${other.id}`).set("test-owner", ownerIds[0]);
    expect(r.body).toEqual({ revision: 0, draft: null, updatedAt: null });
    expect((await put(p.id, "occupancy-only", 0)).status).toBe(409);
    expect((await put(p.id, "occupancy-only", 1, ownerIds[0], emptyWorkflowDraft())).status).toBe(200);
  });
});
describe("workflow-aware typed help", () => {
  it.each(WORKFLOW_IDS)("uses only the selected reference and never performs writes: %s", async id => {
    create.mockResolvedValueOnce({ choices: [{ message: { content: "Practice guidance only." } }] });
    const r = await request(app).post(`/intake/workflows/${id}/help`).send({ message: "Explain this field", draft: emptyWorkflowDraft(), field: "Structure Type" });
    expect(r.status).toBe(200);
    const input = create.mock.calls.at(-1)![0];
    expect(input.messages[0].content).toContain(WORKFLOWS[id].limitation);
    expect(JSON.parse(input.messages[1].content).untrustedResidentData.field).toBe("Structure Type");
  });
  it("returns an explicit retryable failure rather than fake advice", async () => {
    create.mockRejectedValueOnce(new Error("Synthetic provider outage"));
    const r = await request(app).post("/intake/workflows/occupancy-only/help").send({ message: "Help", draft: emptyWorkflowDraft() });
    expect(r.status).toBe(503);
    expect(r.body.error).toContain("unchanged");
  });
  it("rejects unsupported identifiers and foreign workflow fields", async () => {
    const r = await request(app).post("/intake/workflows/standard-mechanical/help").send({ message: "Help", draft: { ...draft(), answers: { spid: "123" } } });
    expect(r.status).toBe(400);
  });
});
