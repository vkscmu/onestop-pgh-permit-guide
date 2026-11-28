import { afterAll, expect, it } from "vitest";
import express from "express";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { db, pool, usersTable, permitDraftsTable as drafts, documentsTable as docs } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import draftRouter from "../src/routes/permit-draft";
import documentRouter from "../src/routes/documents";

const owners = [`projects-${randomUUID()}`, `projects-${randomUUID()}`];
const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  const id = req.get("test-owner");
  if (id) req.user = { id, email: null, firstName: null, lastName: null, profileImageUrl: null };
  req.isAuthenticated = (() => !!req.user) as typeof req.isAuthenticated;
  req.log = { error: () => {}, warn: () => {} } as typeof req.log;
  next();
});
app.use(draftRouter, documentRouter);
const get = (path: string, owner = owners[0]) => request(app).get(path).set("test-owner", owner);
const post = (path: string, body: object, owner = owners[0]) => request(app).post(path).set("test-owner", owner).set("X-Requested-With", "permit-guide").send(body);
const put = (id: string, revision: number, name: string, owner = owners[0]) => request(app).put(`/permit-draft?draftId=${id}`).set("test-owner", owner)
  .set("X-Requested-With", "permit-guide").send({ revision, snapshot: { draft: { contactName: name }, stepId: "contact", ack: false, doneAt: null, location: null } });
afterAll(async () => {
  await db.delete(docs).where(inArray(docs.ownerId, owners));
  await db.delete(drafts).where(inArray(drafts.ownerId, owners));
  await db.delete(usersTable).where(inArray(usersTable.id, owners));
  await pool.end();
});

it("keeps two named projects, answers, revisions, and files separate without weakening owner checks", async () => {
  for (const id of owners) await db.insert(usersTable).values({ id });
  expect((await request(app).get("/permit-drafts")).status).toBe(401);
  expect((await request(app).post("/permit-drafts").set("test-owner", owners[0]).send({ name: "x" })).status).toBe(403);
  const firstList = await get("/permit-drafts");
  const original = firstList.body[0];
  expect(original).toMatchObject({ name: "My first project", isDefault: true });
  const first = await post("/permit-drafts", { name: "  Sidewalk project  " });
  expect(first.status).toBe(201);
  expect(first.body.name).toBe("Sidewalk project");
  const second = await post("/permit-drafts", { name: "Driveway project" });
  expect(second.status).toBe(201);
  expect((await post("/permit-drafts", { name: "   " })).status).toBe(400);
  expect((await post("/permit-drafts", { name: "x".repeat(101) })).status).toBe(400);
  expect((await put(first.body.id, 0, "Fictional A")).status).toBe(200);
  expect((await put(second.body.id, 0, "Fictional B")).status).toBe(200);
  expect((await get(`/permit-draft?draftId=${first.body.id}`)).body.snapshot.draft.contactName).toBe("Fictional A");
  expect((await get(`/permit-draft?draftId=${second.body.id}`)).body.snapshot.draft.contactName).toBe("Fictional B");
  expect((await get("/permit-draft")).body.snapshot).toBeNull();
  expect((await get(`/permit-draft?draftId=${first.body.id}`, owners[1])).status).toBe(404);
  expect((await put(first.body.id, 1, "Foreign", owners[1])).status).toBe(404);
  expect((await get("/permit-draft?draftId=invalid")).status).toBe(400);
  const race = await Promise.all([put(first.body.id, 1, "A"), put(first.body.id, 1, "A")]);
  expect(race.map(r => r.status).sort()).toEqual([200, 409]);
  const rename = (owner: string, revision: number) => request(app).patch(`/permit-drafts/${first.body.id}`).set("test-owner", owner)
    .set("X-Requested-With", "permit-guide").send({ name: "Renamed sidewalk", revision });
  expect((await rename(owners[1], 2)).status).toBe(404);
  expect((await rename(owners[0], 1)).status).toBe(409);
  expect((await rename(owners[0], 2)).body).toMatchObject({ id: first.body.id, name: "Renamed sidewalk", revision: 3 });
  // A rename increments the same revision; a stale form must not overwrite it.
  expect((await put(first.body.id, 2, "stale")).status).toBe(409);
  for (const [id, label] of [[original.id, "legacy"], [first.body.id, "A"], [second.body.id, "B"]]) {
    await db.insert(docs).values({ ownerId: owners[0], draftId: id, name: `${label}.pdf`, size: 20,
      contentType: "application/pdf", category: "Site plan", state: "ready", uploadPath: "isolated-fixture" });
  }
  expect((await get(`/documents?draftId=${first.body.id}`)).body.map((d: { name: string }) => d.name)).toEqual(["A.pdf"]);
  expect((await get(`/documents?draftId=${second.body.id}`)).body.map((d: { name: string }) => d.name)).toEqual(["B.pdf"]);
  expect((await get("/documents")).body.map((d: { name: string }) => d.name)).toEqual(["legacy.pdf"]);
  expect((await get(`/documents?draftId=${first.body.id}`, owners[1])).status).toBe(404);
  const [doc] = await db.select().from(docs).where(eq(docs.draftId, first.body.id));
  for (const method of ["patch", "delete", "post", "get"] as const) {
    const path = `/documents/${doc.id}${method === "post" ? "/complete" : method === "get" ? "/download" : ""}`;
    const response = await request(app)[method](path).set("test-owner", owners[1]).set("X-Requested-With", "permit-guide")
      .send(method === "patch" ? { category: "Site plan", comments: "" } : undefined);
    expect(response.status).toBe(404);
  }
  expect((await post("/documents", { draftId: first.body.id, name: "foreign.pdf", size: 10,
    contentType: "application/pdf", category: "Site plan" }, owners[1])).status).toBe(404);
  expect((await get("/permit-drafts", owners[1])).body.every((p: { id: string }) => p.id !== first.body.id)).toBe(true);
});
