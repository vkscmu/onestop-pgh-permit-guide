---
name: Publishing dependency checks
description: Scope and verification rules for dependency fixes that unblock publishing.
---
Treat code-generation and other development-tool dependencies as part of the
publishing security boundary, not just the production server’s dependencies.

**Why:** Publishing was blocked by advisories in both runtime libraries and a
transitive HTTP client used only by the API generator. A passing application
build alone did not clear the gate.

**How to apply:** Read the failed publish's actual findings, inspect the full
locked dependency tree, prefer maintained parent upgrades, and keep the gate
enabled. When upgrading schema validation, regenerate from OpenAPI with a
matching generator target and run compatibility tests; do not blindly override
the validator's major version. Confirm frozen-lockfile installation and
production builds before asking the user to retry publishing.

Root `pnpm run build` fails in the shell because the Vite configs require
`PORT` and `BASE_PATH`. Publishing builds each artifact with those set, so
verify the web app with `PORT=5000 BASE_PATH=/` and the API build (`collectstatic`) separately
rather than treating the root failure as a publishing blocker.
