---
name: Private document storage verification
description: Verify the entire file lifecycle rather than only a successful direct upload.
---
Direct uploads and server-side reads may use separate authentication and initialization paths. A successful presigned PUT does not prove the application can validate, finalize, serve, or delete the file.

**Why:** Browser uploads succeeded while the server's storage client failed its runtime initialization. The defect appeared only at completion and deletion.

**How to apply:** Verify upload, finalization, private download, ownership rejection, and cleanup using the normal runtime configuration—not temporary test overrides. Runtime setup details belong in project documentation.
