import { afterAll, expect, it } from "vitest";
import express from "express";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { db, pool, usersTable, permitDraftsTable, documentsTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import router from "../src/routes/documents";
import { fenceDocumentGroups, validDocumentType } from "../src/lib/fence-context";

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  const id = req.get("test-owner");
  if (id) req.user = { id, email: null, firstName: null, lastName: null, profileImageUrl: null };
  req.isAuthenticated = (() => !!req.user) as typeof req.isAuthenticated;
  next();
});
app.use(router);
const owners = [`fence-metadata-${randomUUID()}`, `fence-metadata-${randomUUID()}`];
const type = "Scaled Site Plan (required) / Scaled Site Plan (required)";
afterAll(async () => {
  await db.delete(documentsTable).where(inArray(documentsTable.ownerId, owners));
  await db.delete(permitDraftsTable).where(inArray(permitDraftsTable.ownerId, owners));
  await db.delete(usersTable).where(inArray(usersTable.id, owners));
  await pool.end();
});

it("preserves parent and child for every observed document type", () => {
  for (const [group, children] of Object.entries(fenceDocumentGroups)) {
    for (const child of children) expect(validDocumentType(`${group} / ${child}`, "fence")).toBe(true);
  }
  expect(validDocumentType("Scaled Site Plan", "fence")).toBe(false);
  expect(validDocumentType("", "fence")).toBe(false);
  expect(validDocumentType(type, "right-of-way")).toBe(false);
  expect(validDocumentType("Site plan", "right-of-way")).toBe(true);
});

it("persists fence metadata privately, validates types, and protects ownership", async () => {
  for (const id of owners) await db.insert(usersTable).values({ id });
  const [draft] = await db.insert(permitDraftsTable).values({ ownerId: owners[0], isDefault: true }).returning();
  // Isolated metadata fixture: no actual cloud object and no browser access.
  const [doc] = await db.insert(documentsTable).values({
    draftId: draft.id, ownerId: owners[0], name: "fictional-metadata-test.pdf",
    size: 100, contentType: "application/pdf", category: type, comments: "Original comment",
    workflow: "fence", state: "ready", uploadPath: "metadata-test-only",
  }).returning();
  const url = `/documents/${doc.id}`;
  const payload = { category: "Construction Drawings / Site", comments: "Fictional updated comment" };
  expect((await request(app).patch(url).send(payload)).status).toBe(401);
  expect((await request(app).patch(url).set("test-owner", owners[0]).send(payload)).status).toBe(403);
  const patch = (owner: string, data: object) => request(app).patch(url)
    .set("test-owner", owner).set("X-Requested-With", "permit-guide").send(data);
  expect((await patch(owners[1], payload)).status).toBe(404);
  expect((await patch(owners[0], { ...payload, category: "" })).status).toBe(400);
  expect((await patch(owners[0], { ...payload, category: "Other" })).status).toBe(400);
  expect((await patch(owners[0], { ...payload, comments: "x".repeat(2001) })).status).toBe(400);
  const updated = await patch(owners[0], payload);
  expect(updated.status).toBe(200);
  expect(updated.headers["cache-control"]).toContain("no-store");
  expect(updated.body).toMatchObject({ ...payload, workflow: "fence", id: doc.id });
  const list = await request(app).get("/documents").set("test-owner", owners[0]);
  expect(list.body.find((x: { id: string }) => x.id === doc.id)).toMatchObject(payload);
  const other = await request(app).get("/documents").set("test-owner", owners[1]);
  expect(other.body).toEqual([]);
  const [stored] = await db.select().from(documentsTable).where(eq(documentsTable.id, doc.id));
  expect(stored.comments).toBe(payload.comments);
  // A fence file needs a hierarchical type before a signed upload URL is requested.
  expect((await request(app).post("/documents").set("test-owner", owners[0])
    .set("X-Requested-With", "permit-guide").send({
      name: "fictional.pdf", size: 100, contentType: "application/pdf",
      category: "", workflow: "fence",
    })).status).toBe(400);
});
