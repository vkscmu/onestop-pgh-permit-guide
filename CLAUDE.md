# OneStopPGH Permit Practice Guide

A practice space where Pittsburgh residents rehearse City permit applications (EZ Building, right-of-way, EZ Mechanical, EZ Electrical and six newer workflows) with typed and voice help, then copy their own answers into the official OneStopPGH portal. **Nothing is filed, paid, verified or approved here.** Setup for a laptop is in `README.md`.

## Commands (repo root)

| Command | What it does |
| --- | --- |
| `pnpm bootstrap` | `pnpm install` + `uv sync` (Python venv in `artifacts/api-server/.venv`) |
| `pnpm dev` | Django on `127.0.0.1:8000` (migrates first) + Next.js on `localhost:3000`; Next forwards `/api/*` to Django. Open http://localhost:3000 |
| `pnpm dev:demo` | Same as `pnpm dev` with sign-in off: everyone is one shared local demo account (staff, so `/operator/admin` opens too). Django refuses `LOCAL_DEMO_MODE` unless `DEBUG=True`, so it cannot run on a server |
| `pnpm test` | Every offline suite: workflow-export check, all API pytest (permits, accounts, realtime, county lookup), voice-harness `node:test`, frontend Vitest. `--bail` stops at the first failure. Needs PostgreSQL in `DATABASE_URL` for the concurrency tests |
| `pnpm check:proxy` | Starts a throwaway Django + Next pair (temp SQLite, fake Google keys) and checks the `/api` forwarding end to end: trailing-slash routes, CSRF signup, Google `redirect_uri` on the browser origin, host-only session cookie. Safe beside a running `pnpm dev` |
| `pnpm check` | `typecheck` + frontend lint + `pnpm test` + `check:proxy` — run before calling work done |
| `pnpm typecheck` | TypeScript across packages |
| `pnpm --filter @workspace/permit-guide run lint` | ESLint (Next config). Older simulator pages carry React Compiler warnings; keep new code free of them |
| `pnpm --filter @workspace/api-spec run codegen` | Regenerate the React Query client + zod schemas from `lib/api-spec/openapi.yaml` |
| `pnpm --filter @workspace/api-server run workflows:export` | Rewrite `apps/permits/data/workflows.json` after editing `lib/permit-workflows` (the test run fails if you forget) |
| `cd artifacts/api-server && DEBUG=True .venv/bin/python manage.py <cmd>` | `migrate`, `createsuperuser`, `sync_voice_agents`, `storage_smoke`, `export_legacy_drafts` |

The `@workspace/api-server` package scripts (`test:ai`, `voice:sync-*`, its own `dev`/`test`) call `python`/`pytest` from PATH, so activate the venv first: `source artifacts/api-server/.venv/bin/activate`. The root commands find the venv themselves.

Settings come from the root `.env` (copy `.env.example`; every entry is commented, blank means default). `pnpm dev`, `pnpm test` and `manage.py` all read it; shell variables win. `manage.py` needs `DEBUG` set (the root commands default it to True).

Opt-in checks that cost money or call outside services (never part of `pnpm test`): `RUN_LIVE_AI=1` (`pnpm --filter @workspace/api-server test:ai`), `RUN_LIVE_VOICE_DATES=1 RUN_LOCAL_VOICE_FIXTURE=1` (`test:voice-dates:live`), `TEST_LIVE_GIS=1` (live county lookup in pytest), and the Playwright journey `pnpm --filter @workspace/permit-guide test:browser` (needs a running frontend and `playwright install chromium`).

## Repository map

```
artifacts/permit-guide/     Next.js 16 App Router resident app (React 19, Tailwind 4, TanStack Query)
  src/app/                  one page.tsx per URL (+ metadata from src/lib/route-meta.ts); six newer simulators share [workflow]
  src/app/routes.tsx        next/dynamic(ssr:false) loaders for every page body
  src/views/                page bodies (not src/pages — Next would treat that as the Pages Router)
  src/views/auth/           /auth/login, /auth/signup, /auth/callback (Google); /sign-in redirects to /auth/login
  src/components, hooks, lib  simulators, voice/typed help, reference PDF/JSON export, auth helpers (lib/api.ts, auth-context.tsx, auth.ts)
  tests/                    Vitest + Testing Library; tests/browser = Playwright
artifacts/api-server/       Django 5 + DRF + django-allauth (headless) API, all routes under /api
  config/                   settings.py (env-driven, single module), urls.py, asgi.py
  apps/permits/             models, views, services (ai, elevenlabs, storage, location), prompts, management commands, tests
  apps/users/               custom user, signup flags, access codes, email-status
  apps/core, apps/realtime  config endpoint, health check; channels/websocket origin checks
  docs/, *.md               template docs + feature docs (STORAGE, VOICE-PILOT, VOICE-DATES, LOCATION_LOOKUP, ACCOUNT-DRAFTS), tests/README.md (evaluation + DOMI source audit)
lib/api-spec/               openapi.yaml (the contract) + orval config
lib/api-client-react/       generated client; custom-fetch.ts adds credentials + X-CSRFToken
lib/permit-workflows/       shared workflow definitions (frontend imports; API reads the exported JSON)
artifacts/mockup-sandbox/   Replit design-canvas previews only; not part of the product
scripts/local/              root dev/test runners and .env loader
```

## Architecture decisions

- **One origin.** In production (Replit) the platform routes `/api` to Django and everything else to Next. Locally Next rewrites `/api/*` to `API_PROXY_URL` (set by `pnpm dev`), with `skipTrailingSlashRedirect` and a separate trailing-slash rule because Django routes end in `/`. Next's proxy rewrites `Host` to Django's address and sends the browser host as `X-Forwarded-Host`, so `pnpm dev` sets `USE_X_FORWARDED_HOST=True` for Django (bound to loopback only); without it Google would be sent `http://127.0.0.1:8000/...` as the OAuth callback and the state cookie would live on the wrong origin. Leave that setting off anywhere clients can reach Django directly. Keep it this way so cookies, CSRF and allauth behave identically. `NEXT_PUBLIC_API_URL` exists only for a split-origin setup.
- **Sessions + CSRF.** Cookie sessions; every non-GET sends `X-CSRFToken` read fresh from the `csrftoken` cookie (set by `GET /api/auth/user`; Django rotates it at login). After login/signup the app does a full page load to the safe `returnTo`. allauth's `DELETE …/auth/session` answers 401 on a successful sign-out — expected.
- **Browser-only pages.** Page bodies load with `ssr: false` because they read guest drafts from localStorage/sessionStorage during render. Never fetch signed-in data on the server. Keep existing storage keys stable so guest drafts survive deploys. `next/dynamic` options must be inline object literals.
- **Contract first.** `lib/api-spec/openapi.yaml` is hand-maintained and is what orval generates from; Django is tested against it. drf-spectacular's `/api/schema/` can drift — do not switch codegen to it without reconciling. allauth endpoints (`/api/_allauth/browser/v1`) are not in the spec.
- **Adapters.** Storage (`DOCUMENT_STORAGE` = local | s3 | gcs | replit), model provider (`AI_PROVIDER` = openai | anthropic | gemini | openrouter | custom, each through its OpenAI-compatible endpoint in `services/ai.py`; OpenAI also accepts Replit's `AI_INTEGRATIONS_OPENAI_*`) and ElevenLabs (`ELEVENLABS_API_KEY` or the Replit connector) pick plain keys/local folders when Replit services are absent.
- **Schema.** Django migrations own the schema. On Replit, production schema is applied by Publish, so the production start command must never run `migrate`, and avoid data migrations (RunPython) production would need. Dev and post-merge run `migrate`.
- **Logging.** Keep `httpx`/`httpcore` loggers at WARNING; never log signed URLs, storage keys or API keys.
- **Accounts.** allauth headless, email + password; Google only when both credentials are set. Pilot accounts from the old Replit sign-in were deliberately not migrated (matching by unverified email could hand drafts to the wrong person).

## Product rules (from the project owner — keep them)

**Practice only.** AI guidance assesses clarity and plausibility; it is never official verification, an exemption decision, approval, payment or submission. Label the prototype, distinguish draft checks from verified facts, and keep real payment and submission disabled.

**Reference downloads (PDF/JSON).** They help residents copy their own answers into the official portal. Both come from the same current-answer snapshot, are available even when a step is incomplete, and must say that portal import/acceptance is unconfirmed and that downloading does not submit, pay, verify licenses or accept attestations. Export attachment *metadata* only — never file bytes, private paths, signed URLs or account IDs — and select exported fields explicitly. Keep the sharing warning for personal information.

**Source dates.** Use the City's currently linked Applicant Guidance and the document's own heading for its date — not filenames or search ranking (several `_2026` files are headed January 2025). Update the dated source register (`apps/permits/prompts/domi_sources.json`) and evaluation rubrics together; flag version ambiguity; preserve conditional/optional language. The May 2020 DOMI walkthrough is historical only. The demo's completion rules are not the official requirements.

**Capture limits.** The EZ Mechanical/Electrical captures were filled with throwaway values "so we could see all the fields": use them for field names, options, conditions and portal behavior, never as defaults or rules. Neither reached Finish (License Selection was incomplete), so there is no Finish-page or fee evidence — do not invent one. Keep Standard Electrical/Mechanical evidence separate from EZ. The EZ Building capture's fence answers, fee, CMU parcel and placeholder site plan are examples, not rules; never auto-attach the placeholder.

**EZ naming.** The building simulator is "EZ Building" (not "/ EZ Permit"), generic building intake with fence questions only when Fence is selected. `/fence` stays as a legacy URL and the fence field IDs stay as they are. Keep right-of-way and the EZ trades separate.

**Intake flow.** Contact information comes first. Short steps, examples and field-level help. Spoken answers are proposals the resident reviews before anything fills a field. Spoken dates need month, day and four-digit year, confirmed after a full readback. Helper chats stay in browser sessionStorage per project (survive closing the helper). Signed-in residents get named projects with stale-device protection; ask before replacing account answers with browser answers; clearing answers never silently deletes attachments.

**Permit-need screening.** A separate typed/voice conversation before choosing a simulator, following the resident-supplied residential decision diagram (City jurisdiction → residential scope → special cases → combine per work item). Refer possible exemptions to the City's "Work Not Requiring a Permit" page; keep zoning-only BDA distinct from building review; refer gaps to the City. A "Pittsburgh" mailing address does not prove City jurisdiction; county GIS matches keep municipality labels, need resident selection, and keep a manual fallback.

**Typed AI help needs sign-in; admin page.** Guests browse and use simulators and local field checks; every typed AI endpoint returns 401 before the rate limiter (so guests cannot drain it) and each AI call logs counts only (`AiUsage`, no resident text). `/operator/admin` (staff: `is_staff` or `STAFF_USER_IDS`) manages access codes, usage and pausing accounts; those `/api/staff/` routes are deliberately outside the OpenAPI spec. Production needs `SIGNUP_REQUIRES_ACCESS_CODE=true`.

**Voice pilot controls.** Paid voice needs sign-in (typed help and forms do not). Never release a voice reservation because the browser says it disconnected; reservations last at least signed-URL validity + max call length. Operator capacity data is aggregate with no account IDs; operators are an explicit `VOICE_OPERATOR_IDS` allowlist that fails closed. Keep the permit interviewer agent separate from the ElevenLabs account's other agents; verification runs must not edit hosted agent settings.

**Private documents.** Verify finalization, private download, ownership rejection and cleanup — a successful signed upload proves none of those.

## Working on this repo

- Next.js 16 differs from older versions; its bundled docs are in `artifacts/permit-guide/node_modules/next/dist/docs/`.
- Edit `lib/permit-workflows` → run `workflows:export`. Edit `openapi.yaml` → run codegen and update Django + tests together.
- The old drizzle tables (`permit_drafts`, `users`, `sessions`, …) may exist in databases restored from Replit; they are unused — leave them.
- `public/fonts` (PDF font) is copied from `dejavu-fonts-ttf` by `scripts/copy-assets.mjs` before `dev`/`build`; it is gitignored.
- Do not overwrite or delete the GitHub branch `express-vite` (the original Express + Vite version). Check for remote-only commits before pushing; no force-pushes.
- Replit-specific files (`.replit`, `.replit-artifact/`, `replit.md`, `scripts/post-merge.sh`, `.agents/`) keep the Replit copy running and publishing until the move is complete. Leave them unless asked.

**Server deployment.** `deploy/` holds a Docker Compose stack (Caddy HTTPS, Next.js, Django, Celery, PostgreSQL, Redis) with one public origin; see `deploy/README.md`. It has not been run here (no Docker on Replit), so test it on a server before relying on it.
