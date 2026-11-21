import { afterAll, expect, it } from "vitest";
import express from "express";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { db, pool, usersTable, permitDraftsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import router from "../src/routes/permit-draft";

// Identity injection exists only in this isolated test server.
const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  const id = req.get("test-owner");
  if (id) req.user = { id, email: null, firstName: null, lastName: null, profileImageUrl: null };
  req.isAuthenticated = (() => !!req.user) as typeof req.isAuthenticated;
  next();
});
app.use(router);
const owners = [`draft-test-${randomUUID()}`, `draft-test-${randomUUID()}`];
const snapshot = { draft: { contactName: "Fictional Draft Resident", email: "", phone: "" }, stepId: "project", ack: false, doneAt: null, location: null };
afterAll(async () => {
  for (const id of owners) {
    await db.delete(permitDraftsTable).where(eq(permitDraftsTable.ownerId, id));
    await db.delete(usersTable).where(eq(usersTable.id, id));
  }
  await pool.end();
});
it("saves partial drafts privately, rejects stale writes, and persists clearing", async () => {
  for (const id of owners) await db.insert(usersTable).values({ id });
  expect((await request(app).get("/permit-draft")).status).toBe(401);
  expect((await request(app).put("/permit-draft").set("test-owner", owners[0]).send({ revision: 0, snapshot })).status).toBe(403);
  const empty = await request(app).get("/permit-draft").set("test-owner", owners[0]);
  expect(empty.body).toEqual({ revision: 0, snapshot: null, updatedAt: null });
  expect(empty.headers["cache-control"]).toContain("no-store");
  const put = (owner: string, revision: number, draft = snapshot) => request(app).put("/permit-draft")
    .set("test-owner", owner).set("X-Requested-With", "permit-guide").send({ revision, snapshot: draft });
  const saved = await put(owners[0], 0);
  expect(saved.status).toBe(200);
  expect(saved.body.revision).toBe(1);
  const reloaded = await request(app).get("/permit-draft").set("test-owner", owners[0]);
  expect(reloaded.body.snapshot).toEqual(snapshot);
  const other = await request(app).get("/permit-draft").set("test-owner", owners[1]);
  expect(other.body.snapshot).toBeNull();
  expect((await put(owners[1], 1)).status).toBe(409);
  const race = await Promise.all([put(owners[0], 1), put(owners[0], 1)]);
  expect(race.map(r => r.status).sort()).toEqual([200, 409]);
  const invalid = await request(app).put("/permit-draft").set("test-owner", owners[0]).set("X-Requested-With", "permit-guide")
    .send({ revision: 2, snapshot: { ...snapshot, draft: { phone: 123 } } });
  expect(invalid.status).toBe(400);
  expect((await put(owners[0], 2, { ...snapshot, draft: { contactName: "", email: "", phone: "" } })).status).toBe(200);
  expect((await request(app).get("/permit-draft").set("test-owner", owners[0])).body.snapshot.draft.contactName).toBe("");
});
