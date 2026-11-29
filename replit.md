# OneStopPGH Permit Practice Guide

Project context, commands, architecture decisions and product rules live in **`CLAUDE.md`** (shared with local Claude Code development); laptop setup is in `README.md`. Read CLAUDE.md first. This file only covers what differs on Replit.

## On Replit

- Artifacts: `artifacts/permit-guide` (Next.js, preview `/`, workflow `artifacts/permit-guide: web`), `artifacts/api-server` (Django at `/api`, workflow `artifacts/api-server: API Server`), `artifacts/mockup-sandbox` (design canvas only).
- Replit routes `/api` to Django itself, so `API_PROXY_URL` is unset here and Next does no forwarding. No root `.env` is used; secrets come from Replit (`SESSION_SECRET` doubles as Django's `SECRET_KEY`; `REPLIT_DOMAINS` supplies hosts and the frontend URL; App Storage, the OpenAI AI integration and the ElevenLabs connector are picked up automatically).
- Python packages live in `.pythonlibs` (not `.venv`); `scripts/post-merge.sh` installs them with uv and runs `migrate` on the dev database.
- Validation workflow `intake-regressions` runs `pnpm test:intake` (same as `pnpm test`).
- Publishing builds each artifact separately; the Django production command must never run `migrate` (Publish applies the schema).
- The Next dev server only serves scripts to origins in `allowedDevOrigins` (`next.config.ts`); a blank preview with a "Blocked cross-origin request" log means a host is missing there.
- Git commands from the agent shell need the `DANGEROUSLY_ALLOW_GIT=1` prefix.

## Access control (pilot)
- Production needs `SIGNUP_REQUIRES_ACCESS_CODE=true` and `STAFF_USER_IDS` (comma-separated account ids of admins). Admins open `/operator/admin` to create access codes, review AI usage and pause accounts.
- Typed AI help requires sign-in (`AI_HELP_REQUIRES_LOGIN`, default on). The new `AiUsage` table is created when you Publish.
