# OneStopPGH Permit Practice Guide

A practice space where Pittsburgh residents rehearse City permit applications (EZ Building, right-of-way, EZ Mechanical/Electrical and other workflows) with typed and voice help, then copy their answers into the official portal themselves. Nothing is filed, paid or verified.

## Run & Operate

- Frontend: `artifacts/permit-guide` (Next.js App Router, preview `/`; `next dev` in development, `next build` + `next start` when published). API: `artifacts/api-server` (Django, served at `/api`).
- `pnpm test:intake` — frontend Vitest + API pytest + workflow-export check + offline voice-harness checks
- `pnpm run typecheck` — TypeScript checks across packages
- `pnpm --filter @workspace/permit-guide run lint` — ESLint (Next config). Older simulator pages carry React Compiler warnings; keep new code free of them.
- `pnpm --filter @workspace/api-spec run codegen` — regenerate the React Query client from `lib/api-spec/openapi.yaml`
- `pnpm --filter @workspace/api-server run workflows:export` — rewrite `apps/permits/data/workflows.json` after editing `lib/permit-workflows`
- From `artifacts/api-server`: `DEBUG=True python manage.py <cmd>` — `migrate`, `createsuperuser`, `sync_voice_agents`, `storage_smoke`, `export_legacy_drafts`
- Env: `DATABASE_URL`; `SESSION_SECRET` doubles as Django's `SECRET_KEY`. Optional: `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` (shows the Google button), `VOICE_OPERATOR_IDS`. See `artifacts/api-server/.env.example`.

## Stack

- pnpm workspace, Node 24, TypeScript 5.9; React 19, Next.js 16 (from the CodingPA next-js-template), Tailwind 4, TanStack Query
- API: Django 5 + DRF, django-allauth (headless, email + password, optional Google), uvicorn in production
- DB: PostgreSQL, schema owned by Django migrations
- API client: Orval from OpenAPI; tests: Vitest (frontend), pytest (API)

## Where things live

- API contract: `lib/api-spec/openapi.yaml` (Django must match it; sign-in endpoints are allauth's, under `/api/_allauth/browser/v1`, and are not in the spec)
- Permit API code: `artifacts/api-server/apps/permits` (models, views, services, prompts, management commands, tests)
- Shared workflow definitions: `lib/permit-workflows` (frontend imports it; the API reads the exported JSON)
- Frontend routes: `artifacts/permit-guide/src/app` (one `page.tsx` per URL with its metadata from `src/lib/route-meta.ts`; the six newer simulators share `[workflow]`). Page bodies live in `src/views` (not `src/pages`, which Next would treat as the Pages Router) and load browser-only via `src/app/routes.tsx`.
- Sign-in: template pages `/auth/login`, `/auth/signup`, `/auth/callback` (`src/views/auth`), helpers `src/lib/{api,auth-context,auth}.ts`. The old `/sign-in` address redirects to `/auth/login` with its query string.
- Feature docs: `artifacts/api-server/*.md` and `artifacts/api-server/tests/README.md`

## Architecture decisions

- The Express API was replaced by Django on 2026-11-28. Pilot accounts from Replit sign-in were not migrated; old drafts can be exported once with `export_legacy_drafts` (gitignored output).
- Sessions are cookie-based; every signed-in write sends `X-CSRFToken` from the `csrftoken` cookie (set by `GET /api/auth/user`). The generated client does this automatically.
- Storage, OpenAI and ElevenLabs sit behind adapters that use Replit services when available and plain keys or local folders elsewhere.
- Pages render in the browser only (`ssr: false`) because they read guest drafts from localStorage/sessionStorage while rendering; the server sends per-route metadata. Signed-in data is never fetched on the server.
- The API is same-origin by default; `NEXT_PUBLIC_API_URL` points the frontend (and the generated client, via `setBaseUrl`) at a separate Django host for local development.
- Production schema comes from Publish (the database already had tables before the switch), so production startup does not run `migrate`.

## Product

- Permit-need triage ("Do I need a permit?"), typed and voice
- Practice simulators for EZ Building, right-of-way and other City workflows, with field checks, county address lookup and printable/JSON reference packets
- Signed-in residents keep named projects, drafts and private supporting files; pilot voice help is rate-limited per resident and overall

## Gotchas

- The old drizzle tables (`permit_drafts`, `users`, `sessions`, …) still exist in the dev database and are unused. Leave them.
- `manage.py` needs `DEBUG` set explicitly outside pytest.
- The PDF font is copied from `dejavu-fonts-ttf` into `public/fonts` (gitignored) by `scripts/copy-assets.mjs`, which runs before `dev` and `build`.
- The Next dev server only serves its scripts to origins listed in `allowedDevOrigins` (`next.config.ts`); a blank preview with a "Blocked cross-origin request" log means a host is missing there.
- Paid live checks are opt-in: `RUN_LIVE_AI=1` (`test:ai`), `RUN_LIVE_VOICE_DATES=1 RUN_LOCAL_VOICE_FIXTURE=1` (`test:voice-dates:live`), `TEST_LIVE_GIS=1`.

## Pointers

- See the `pnpm-workspace` skill for workspace structure and TypeScript setup
