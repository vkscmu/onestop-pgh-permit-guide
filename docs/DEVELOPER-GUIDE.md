# OneStopPGH developer guide

For the person who will run, change or deploy the project. This is a readable summary; `CLAUDE.md` (and `AGENTS.md` for Codex and other agents) is the maintained source of truth for commands, architecture decisions and product rules, and wins if they differ. Written for City staff and partners? See [OVERVIEW.md](OVERVIEW.md).

## A. Stack and repository layout
| Part | Technology | **Location** |
|---|---|---|
| Resident app | Next.js 16 App Router, React 19, Tailwind 4, TanStack Query | `artifacts/permit-guide` |
| Backend API | Django 5, Django REST Framework, django-allauth (headless), Channels/Daphne, Celery | `artifacts/api-server` |
| API contract | Hand-maintained OpenAPI file; orval generates the React Query client and zod schemas | `lib/api-spec`, `lib/api-client-react` |
| Shared workflow definitions | TypeScript; the API reads an exported JSON copy | `lib/permit-workflows` |
| Local runners | Node scripts that load `.env`, start Django and Next together, and run the tests | `scripts/local` |
| Server deployment kit | Docker Compose, Caddy, PostgreSQL, Redis | `deploy/` |
| Overview video and slide deck | Replit artifacts, not part of the product | `artifacts/permit-guide-video`, `artifacts/permit-guide-deck` |
| Design canvas previews | Replit only, not part of the product | `artifacts/mockup-sandbox` |

Inside the Next.js app, `src/app` holds one `page.tsx` per URL, `src/views` holds the page bodies (not `src/pages`, which Next would treat as the Pages Router), and `src/app/routes.tsx` loads each body with `next/dynamic` and `ssr: false`. The Django project has `config/` (one environment-driven `settings.py`, `urls.py`, `asgi.py`), `apps/permits` (models, views, services, prompts, management commands), `apps/users` (custom user, access codes, signup flags) and `apps/core` and `apps/realtime` (config endpoint, health check, websocket origin checks).

## Branches and agents

`main` is the product. `demo` signs every visitor in automatically (no account or access code) for demos; it is `main` plus that one change, so merge `main` into it after changes. `vercel-supabase` adds Vercel, Supabase and Render deployment files and a guide at `deploy/vercel-supabase/README.md` (not yet tested on real accounts). `local-demo` and `server-deploy` currently match `main`. The `express-vite` branch holds the original Express + Vite version and is not maintained. Codex reads `AGENTS.md` and Claude Code reads `CLAUDE.md`; both work from a plain clone with no Replit account.

## B. Running it on a laptop
1. Install Node 24 and pnpm 10, and `uv` for Python 3.12 or newer.
2. From the repository root, run `pnpm bootstrap`. It runs `pnpm install` and `uv sync`, which creates the Python environment in `artifacts/api-server/.venv`.
3. Optionally copy `.env.example` to `.env`. Every entry is commented, and a blank value means the default: SQLite, local file storage, no AI and no voice.
4. Run `pnpm dev`. Django starts on `127.0.0.1:8000` after migrating, and Next.js on `localhost:3000`. Open http://localhost:3000.
5. For a demo with no sign-in, run `pnpm dev:demo` instead. Everyone is signed in as one shared demo account that is also staff, so `/operator/admin` opens too.

To add AI help, choose a model provider with `AI_PROVIDER` (`openai`, `anthropic`, `gemini`, `openrouter` or `custom`) and set its key, for example `OPENAI_API_KEY`, in `.env`. Every provider is reached through its OpenAI-compatible endpoint, so one code path serves them all; `AI_MODEL` and `AI_BASE_URL` override the default model and endpoint. To add voice help, set `ELEVENLABS_API_KEY` from the same ElevenLabs account that owns the hosted agents, because the agent IDs are fixed in `apps/permits/services/elevenlabs.py`. SQLite is fine for a quick look, but voice capacity, upload limits and first-project creation rely on PostgreSQL row locks, so use PostgreSQL (`DATABASE_URL`) for real testing.

## C. Commands
| **Command** | **What it does** |
|---|---|
| `pnpm dev` | Django and Next.js together; Next forwards `/api/*` to Django |
| `pnpm dev:demo` | Same, with sign-in off (local only) |
| `pnpm test` | All offline suites: workflow export check, API pytest, voice-harness tests, frontend Vitest. Needs PostgreSQL for the concurrency tests |
| `pnpm check:proxy` | Starts a throwaway Django and Next pair and checks the `/api` forwarding, CSRF signup, Google redirect address and session cookie |
| `pnpm check` | Typecheck, lint, tests and the proxy check; run before calling work done |
| `pnpm typecheck` | TypeScript across packages |
| `pnpm --filter @workspace/api-spec run codegen` | Regenerate the client and schemas from `lib/api-spec/openapi.yaml` |
| `pnpm --filter @workspace/api-server run workflows:export` | Rewrite the workflows JSON after editing `lib/permit-workflows`; the tests fail if you forget |
| `manage.py migrate`, `createsuperuser`, `sync_voice_agents`, `storage_smoke` | Run from `artifacts/api-server` with `DEBUG=True` set |

Some checks cost money or call outside services and are never part of `pnpm test`: live AI (`RUN_LIVE_AI=1`), live voice dates, live county lookup (`TEST_LIVE_GIS=1`), and the Playwright journey, which needs a running frontend and `playwright install chromium`.

## D. Architecture decisions to keep
- **One browser origin.** The browser sees a single origin so cookies, CSRF and Google sign-in behave the same everywhere. On Replit the platform routes `/api` to Django. Locally Next rewrites `/api/*` to Django, with a separate rule for trailing slashes because Django routes end in `/`. Django trusts `X-Forwarded-Host` only when `USE_X_FORWARDED_HOST=True`; leave it off anywhere clients can reach Django directly.
- **Cookie sessions and CSRF.** Every non-GET request sends `X-CSRFToken`, read fresh from the `csrftoken` cookie. After login or signup the app does a full page load. allauth answers 401 on a successful sign-out; that is expected.
- **Browser-only pages.** Page bodies use `ssr: false` because they read guest drafts from browser storage while rendering. Never fetch signed-in data on the server, and keep existing storage keys stable so guest drafts survive deploys.
- **Contract first.** `lib/api-spec/openapi.yaml` is the contract and is what the client is generated from. drf-spectacular's `/api/schema/` can drift from it. The staff routes and the allauth endpoints are deliberately not in the spec.
- **Adapters.** Document storage is `local`, `s3`, `gcs` or `replit`. The model provider (OpenAI, Claude, Gemini, OpenRouter or any OpenAI-compatible server) and ElevenLabs use plain API keys when Replit's own connections are absent.
- **Schema changes.** Django migrations own the schema. On Replit, Publish applies the production schema, so the production start command must never run `migrate`, and data migrations that production would need should be avoided.
- **Logging.** Keep `httpx` and `httpcore` loggers at WARNING. Never log signed URLs, storage keys or API keys.
- **Accounts.** Email and password through allauth headless. Google sign-in appears only when both Google credentials are set. Accounts from the original Replit sign-in were deliberately not migrated, because matching on unverified email could hand drafts to the wrong person.

## E. Data model
| **Model** | **Purpose** |
|---|---|
| `User` | Custom user keyed on email, with a short unambiguous id |
| `AccessCode`, `AccessCodeRedemption` | Signup codes and who used them |
| `PermitDraft` | A resident's saved project and answers |
| `PermitDocument` | Metadata for a private supporting file; the bytes live in the storage adapter |
| `VoiceUsage`, `VoiceEvent` | Voice reservations and capacity accounting, without identities in operator views |
| `AiUsage` | Counts per AI call; no resident text is stored |

## F. API surface

All routes are under `/api` and end in `/`. Examples, grouped:
| **Area** | **Routes** |
|---|---|
| Health and session | `healthz`, `auth/user`, `auth/access-code/`, `auth/email-status/`, allauth at `/api/_allauth/` |
| Projects | `permit-drafts`, `permit-drafts/<id>`, `permit-draft`, `workflow-drafts/<workflow>` |
| Documents | `documents`, `documents/<id>`, `.../complete`, `.../download`, `documents/uploads/<token>` |
| Intake help | `intake/location`, `intake/check`, `intake/help`, `intake/fence/help`, `intake/ez/<trade>/help`, `intake/workflows/<workflow>/help`, `intake/permit-need` |
| Voice | `intake/voice/session`, `intake/voice/triage-session`, `intake/voice/extract`, `operator/voice-capacity` |
| Staff | `staff/access-codes`, `staff/usage`, `staff/users`, `staff/users/<id>/pause`, `.../restore` |
| Docs | `/api/schema/` and `/api/docs/` |

## G. Accounts, staff and the two admin pages
- Typed AI endpoints return 401 for guests before the rate limiter runs, so guests cannot use up the AI budget. Set `AI_HELP_REQUIRES_LOGIN=False` only for local experiments.
- `SIGNUP_REQUIRES_ACCESS_CODE=True` makes signup need a code. `SIGNUP_ENABLED=False` hides signup.
- **Staff page** at `/operator/admin`: access codes, AI usage counts, and pausing or restoring accounts. A user qualifies if Django `is_staff` is set or their id is listed in `STAFF_USER_IDS`. The page shows your account id when access is denied, so you can copy it into the setting.
- **Django admin** at `/api/admin/` by default (change it with `ADMIN_URL`). It needs a superuser: `manage.py createsuperuser`.
- **Voice capacity page** at `/operator/voice` is limited to ids in `VOICE_OPERATOR_IDS`, and fails closed when the list is empty.
- There are no default admin credentials anywhere. A new environment has no staff account until you create one.

## H. Local demo mode

`LOCAL_DEMO_MODE=True` adds a middleware that signs any visitor without a session in as the shared account `demo@localhost.invalid`, which is staff. Django refuses to start with this setting unless `DEBUG=True`, so it cannot be turned on in a deployed server. `pnpm dev:demo` sets both for you. The behavior is covered by three tests in `apps/users/tests/test_local_demo.py`.

## I. Deploying to your own server

`deploy/` contains a Docker Compose stack: Caddy for HTTPS, the Next.js app, Django served by Daphne, Celery worker and scheduler, PostgreSQL and Redis. Caddy serves one public address, sending `/api/*` to Django and everything else to Next.js. It has not been run on a real server, because Replit has no Docker. Test it on a throwaway server first.
1. Use a Linux server with Docker, a domain pointed at it, and ports 80 and 443 open.
2. Copy `deploy/server.env.example` to `deploy/server.env` and fill it in: `SITE_ADDRESS`, `POSTGRES_PASSWORD`, `SECRET_KEY`, `ALLOWED_HOSTS`, `FRONTEND_URL`, `CSRF_TRUSTED_ORIGINS`, `ADMIN_URL` and the optional keys.
3. From the repository root run: `docker compose -f deploy/docker-compose.server.yml --env-file deploy/server.env up -d --build`
4. Create the first admin: `docker compose -f deploy/docker-compose.server.yml --env-file deploy/server.env exec api python manage.py createsuperuser`
5. Check `https://<your domain>/api/healthz`, then sign in and open `/operator/admin`.
6. Back up the `postgres_data` and `private_documents` volumes.

With `DEBUG=False`, Django requires `SECRET_KEY` and applies HTTPS redirects, strict transport security and secure cookies. The API container runs `migrate` at start when launched as `daphne`. That is right for your own server, but it is the opposite of the Replit rule in section D.

## J. Environment variables
| **Variable** | **Meaning** |
|---|---|
| `DEBUG` | No default outside tests and the root runners; must be set explicitly |
| `SECRET_KEY` | Required when `DEBUG` is off |
| `DATABASE_URL` | PostgreSQL URL; blank means a SQLite file |
| `REDIS_URL` | Optional cache, websockets and Celery; blank means in-memory and eager tasks |
| `ALLOWED_HOSTS`, `FRONTEND_URL`, `CSRF_TRUSTED_ORIGINS`, `CORS_ALLOWED_ORIGINS` | Host and origin controls |
| `USE_X_FORWARDED_HOST` | Trust the proxy's forwarded host |
| `ADMIN_URL` | Django admin path; default `api/admin/` |
| `AI_PROVIDER`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL` | Typed help and answer review: which model provider, its key, and optional model or endpoint overrides |
| `ELEVENLABS_API_KEY`, `VOICE_OPERATOR_IDS` | Voice help and the capacity page |
| `DOCUMENT_STORAGE`, `DOCUMENT_STORAGE_DIR`, `DOCUMENT_BUCKET`, `S3_ENDPOINT_URL`, `AWS_*` | Where private files are stored |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional Google sign-in |
| `SIGNUP_ENABLED`, `SIGNUP_REQUIRES_ACCESS_CODE`, `AI_HELP_REQUIRES_LOGIN`, `STAFF_USER_IDS` | Account and access controls |
| `EMAIL_*`, `DEFAULT_FROM_EMAIL` | Outgoing mail; blank prints emails to the console |
| `LOCAL_DEMO_MODE` | No-sign-in demo; refused unless `DEBUG=True` |

Never put real keys in the repository. On Replit use the Secrets tool, and on a server use `deploy/server.env`, which is ignored by Git.

## K. Product rules that code changes must respect
- **Practice only.** Label the prototype, separate draft checks from verified facts, and keep real payment and submission disabled.
- **Reference downloads.** The PDF and JSON come from the same snapshot of current answers, work even when a step is incomplete, and carry the not-submitted and unconfirmed-import wording. Export attachment metadata only, and choose exported fields explicitly.
- **Source dates.** Use the City's currently linked guidance and the document's own heading. Update the dated source register and the evaluation rubrics together.
- **Capture limits.** The EZ Mechanical and EZ Electrical captures show field names, options and conditions only. Do not turn their example values into defaults or rules, and do not invent a Finish page.
- **Naming.** The building simulator is "EZ Building". `/fence` stays as a legacy URL and its field ids stay as they are.
- **Spoken answers.** Always proposals the resident approves. Dates need month, day and four-digit year, confirmed after a full readback.
- **Voice reservations.** Never release one because the browser reports a disconnect. Keep the permit interviewer agent separate from other agents on the ElevenLabs account, and do not edit hosted agent settings during verification runs.
- **Private documents.** Verify finalization, ownership rejection, private download and cleanup, not only that a signed upload succeeded.

## L. Replit-specific notes
- The published app is routed by Replit: `/api` to Django, everything else to Next.js.
- Publishing needs `STAFF_USER_IDS` set in production if you want an admin without creating a superuser.
- Publishing runs a security scan of the locked dependencies, including the build tools, and it can block a publish. Keep the Python and Node dependency trees patched.
- The video and slide artifacts only add files under `artifacts/`; they do not affect the product build.

## M. Known gaps and suggested follow-ups
- **Untested deployments.** The Docker server kit in `deploy/` and the Vercel + Supabase + Render setup in `deploy/vercel-supabase/` have never been run on real accounts or a real server. The Vercel setup is the less certain of the two: the monorepo root-directory settings, the build-time `/api` proxying, Supabase's poolers and browser uploads to Supabase Storage are all unverified.
- Voice with real microphones and speakers is not covered by automated tests; headless browser audio can stall even when the agent connection works.
- A tagged PDF for screen-reader users, checks for overlapping text in reference PDFs, and alerts before voice capacity runs out are proposed but not built.
- Also proposed, not built: finding vacant parcels that have no street address, cleaning up abandoned uploads automatically, warnings when the county lookup is down or City guidance changes, and running the backend tests on a Mac as well as Linux.
