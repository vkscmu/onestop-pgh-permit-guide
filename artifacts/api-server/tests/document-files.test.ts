import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesSignature, validFileName, MAX_BYTES } from "../src/lib/document-files";
import { RequestDocumentUploadBody } from "@workspace/api-zod";
import { validDocumentType } from "../src/lib/fence-context";

test("upload metadata bounds and categories", () => {
  const valid = { name: "site.pdf", size: MAX_BYTES, contentType: "application/pdf", category: "Site plan" };
  assert.equal(RequestDocumentUploadBody.safeParse(valid).success, true);
  for (const size of [0, -1, MAX_BYTES + 1, 1.2]) {
    assert.equal(RequestDocumentUploadBody.safeParse({ ...valid, size }).success, false);
  }
  assert.equal(RequestDocumentUploadBody.safeParse({ ...valid, contentType: "text/html" }).success, false);
  assert.equal(validDocumentType("Invented", "right-of-way"), false);
  assert.equal(validDocumentType("Scaled Site Plan (required) / Scaled Site Plan (required)", "fence"), true);
  assert.equal(validDocumentType("Site plan", "fence"), false);
  assert.equal(RequestDocumentUploadBody.safeParse({ ...valid, comments: "x".repeat(2001) }).success, false);
  assert.equal(RequestDocumentUploadBody.safeParse({ ...valid, category: "x".repeat(201) }).success, false);
});
test("filenames cannot masquerade as supported types or inject paths/headers", () => {
  assert.equal(validFileName("site.PDF", "application/pdf"), true);
  assert.equal(validFileName("photo.jpeg", "image/jpeg"), true);
  for (const name of ["site.html", "../site.pdf", "dir\\site.pdf", "site\r\n.pdf", ""]) {
    assert.equal(validFileName(name, "application/pdf"), false);
  }
  assert.equal(validFileName("photo.png", "image/jpeg"), false);
});
test("check signatures rather than trusting browser MIME", () => {
  assert.equal(matchesSignature(Buffer.from("%PDF-1.7"), "application/pdf"), true);
  assert.equal(matchesSignature(Buffer.from([137,80,78,71,13,10,26,10]), "image/png"), true);
  assert.equal(matchesSignature(Buffer.from([255,216,255,224]), "image/jpeg"), true);
  for (const type of ["application/pdf", "image/png", "image/jpeg"]) {
    assert.equal(matchesSignature(Buffer.from("<script>"), type), false);
    assert.equal(matchesSignature(Buffer.alloc(0), type), false);
  }
});
