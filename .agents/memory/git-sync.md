---
name: Git synchronization
description: Preserve both workspace and GitHub histories when their snapshots already contain the same fixes.
---
Check commits unique to both sides before describing a push as a fast-forward.
Do not infer ancestry merely from a small local-ahead count or matching code.

**Why:** GitHub contained voice-agent changes whose content was already present
in the workspace, but their commits were not ancestors of the local branch.
Replacing the remote tip would have discarded that history unnecessarily.

**How to apply:** Preserve both histories with a normal merge when appropriate,
then push without force and verify the remote tip. Prefer ordinary Git through
Replit's authenticated GitHub proxy over reconstructing commits through the API.

The GitHub branch `express-vite` preserves the app on its original Express and
Vite stack, from before the planned Django and Next.js move. Do not overwrite or
delete it. The migration lands on `main`.
**Why:** the user asked for a branch so they could continue with either stack.
