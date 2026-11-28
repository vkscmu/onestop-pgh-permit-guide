---
name: Local development off Replit
description: Durable reasons behind the laptop setup that are not obvious from CLAUDE.md or the code.
---

CLAUDE.md is the primary project context; replit.md only points to it and lists Replit differences.
**Why:** the user is moving to Claude Code locally but keeps the Replit app running and publishing until then.
**How to apply:** put new project rules in CLAUDE.md; touch replit.md only for Replit-only behavior.

Locally the browser must see a single origin (Next forwards /api to a loopback-only Django that trusts X-Forwarded-Host), rather than a split frontend/API origin.
**Why:** allauth builds Google's OAuth callback from the request host and keeps OAuth state in the session cookie; any other arrangement sends Google an address that is not where the cookie lives.
**How to apply:** when changing the forwarding or Django host settings, run the end-to-end proxy check, not just unit tests.
