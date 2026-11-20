import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { createServer } from "node:http";
import { db, pool, usersTable, permitDraftsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import documentsRouter from "../src/routes/documents";

// An isolated test HTTP server, never mounted by the application.
test("concurrent completions finish and release a one-connection pool", { timeout: 15000 }, async () => {
  pool.options.max = 1;
  pool.options.connectionTimeoutMillis = 1500;
  const ownerId = `document-concurrency-${randomUUID()}`;
  await db.insert(usersTable).values({ id: ownerId });
  const app = express();
  app.use((req, _res, next) => {
    req.user = { id: ownerId, email: null, firstName: null, lastName: null, profileImageUrl: null };
    req.isAuthenticated = (() => true) as typeof req.isAuthenticated;
    req.log = { error: () => {}, warn: () => {} } as typeof req.log;
    next();
  });
  app.use(documentsRouter);
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    // Missing IDs exercise every DB operation through the locked completion
    // transaction, without uploading cloud files or triggering external AI.
    const responses = await Promise.all(Array.from({ length: 6 }, () =>
      fetch(`http://127.0.0.1:${address.port}/documents/${randomUUID()}/complete`, {
        method: "POST", headers: { "X-Requested-With": "permit-guide" },
        signal: AbortSignal.timeout(8000),
      })));
    assert.deepEqual(responses.map(r => r.status), [404, 404, 404, 404, 404, 404]);
    await Promise.all(responses.map(r => r.text()));
    const result = await db.execute(sql`select 1 as available`);
    assert.equal(result.rows[0]?.available, 1);
    assert.equal(pool.waitingCount, 0);
    assert.equal(pool.idleCount, 1);
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await db.delete(permitDraftsTable).where(eq(permitDraftsTable.ownerId, ownerId));
    await db.delete(usersTable).where(eq(usersTable.id, ownerId));
    await pool.end();
  }
});
