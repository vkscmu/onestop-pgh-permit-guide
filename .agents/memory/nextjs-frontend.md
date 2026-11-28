---
name: Next.js resident app
description: Constraints and pitfalls for the Next.js (App Router) permit-guide frontend.
---

- Pages stay browser-only (next/dynamic with ssr: false). They read guest drafts from localStorage/sessionStorage while rendering, so server rendering them would produce hydration mismatches.
  **Why:** guest drafts must keep working after the move; signed-in data stays out of server rendering by design.
  **How to apply:** add a new page as a view plus an entry in the client routes file; put SEO text in the server page's metadata.
- next/dynamic options must be an inline object literal; a shared options constant fails to compile with "options must be an object literal".
- Screenshots load the app from 127.0.0.1. Without that host in allowedDevOrigins, the Next 16 dev server blocks its scripts and the page renders blank.
- Template auth pages push to "/" after login; this app instead does a full page load to the safe ?returnTo= so every hook re-reads the session and the CSRF cookie rotated by login.
- allauth's DELETE session answers 401 on a successful sign-out, so a browser console 401 there is expected.
