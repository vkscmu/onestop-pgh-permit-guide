# OneStopPGH Permit Practice Guide

A practice space where Pittsburgh residents rehearse City permit applications with typed and voice help, then copy their answers into the official OneStopPGH portal themselves. Nothing is filed, paid or verified.

## See it

[![60-second overview trailer](docs/media/trailer-poster.jpg)](docs/media/onestoppgh-trailer.mp4)

*Click the image for the 60-second overview trailer (silent screen recording of the animated overview film).*

| Home: choose a practice form | Do I need a permit? |
|---|---|
| ![Home page with the practice forms](docs/screenshots/home.jpg) | ![Permit-need screening with typed and voice help](docs/screenshots/do-i-need-a-permit.jpg) |
| **EZ Building, step 1 of 6** | **Occupancy Only** |
| ![EZ Building practice form](docs/screenshots/ez-building.jpg) | ![Occupancy Only practice form](docs/screenshots/occupancy-only.jpg) |

- `artifacts/permit-guide` — Next.js resident app
- `artifacts/api-server` — Django API (served under `/api`)
- `lib/` — OpenAPI contract, generated client, shared workflow definitions

Project context for AI coding assistants and contributors is in [`CLAUDE.md`](CLAUDE.md).

## Run it on your laptop (macOS or Linux)

### 1. Install the tools

| Tool | Version | Install |
| --- | --- | --- |
| Node.js | 24 (`.nvmrc`) | `nvm install` (or fnm / volta) |
| pnpm | 10.26.1 (`packageManager` in `package.json`) | `corepack enable` |
| Python | 3.13 (`.python-version`) | uv installs it for you; pyenv also works |
| uv | recent (0.13 is used on Replit) | `curl -LsSf https://astral.sh/uv/install.sh \| sh` or `brew install uv` |
| PostgreSQL | 16 | see step 3 |

### 2. Install dependencies

```sh
git clone <repo-url> onestop-pgh-permit-guide
cd onestop-pgh-permit-guide
pnpm bootstrap          # pnpm install + uv sync (creates artifacts/api-server/.venv)
cp .env.example .env    # every setting is listed and commented; blank = default
```

### 3. Set up a database

The app runs on PostgreSQL. (A blank `DATABASE_URL` falls back to a SQLite file, which is fine for a quick look, but voice capacity, upload limits and first-project creation rely on PostgreSQL row locks, and their tests fail on SQLite.)

**Local PostgreSQL**

```sh
# macOS
brew install postgresql@16 && brew services start postgresql@16
createdb permitguide
# Linux (Debian/Ubuntu)
sudo apt install postgresql && sudo -u postgres createuser -s "$USER" && createdb permitguide
```

Then in `.env`: `DATABASE_URL=postgres://localhost:5432/permitguide` (add `USER:PASSWORD@` if your server needs them).

**Hosted (e.g. Supabase)** — create a project, copy its PostgreSQL connection string (the project's **Connect** dialog), and set `DATABASE_URL=postgres://...?sslmode=require`. The test suite creates and drops a `test_<name>` database next to it, so the user must be allowed to create databases; if your host does not allow that, run tests against a local PostgreSQL.

`pnpm dev` applies Django migrations on start. Create an admin account (Django admin at `/api/admin/`) with:

```sh
cd artifacts/api-server && DEBUG=True .venv/bin/python manage.py createsuperuser
```

**Optional: bring over the pilot data from Replit.** In the Replit Shell, dump the development database (the `public` schema holds everything this app uses):

```sh
pg_dump --no-owner --no-acl --schema=public -Fc "$DATABASE_URL" -f pilot.dump
```

Download `pilot.dump`, then restore it into an empty database and let migrations catch up:

```sh
createdb permitguide
pg_restore --no-owner --no-acl -d permitguide pilot.dump     # or -d "$SUPABASE_URL"
pnpm dev                                                      # runs migrate first
```

For the published app's data, use the production database's connection string from Replit's database tool instead of `$DATABASE_URL`. The dump contains residents' email addresses and draft answers: keep it private and delete it when you are done. It also contains a few unused tables from the earlier Express version (`permit_drafts`, `users`, `sessions`); they are harmless.

### 4. Run and test

```sh
pnpm dev     # Django on :8000 + Next.js on :3000 → open http://localhost:3000
pnpm test    # all offline backend and frontend tests
pnpm check   # typecheck + lint + tests + an end-to-end check of the /api forwarding
```

`pnpm dev` forwards `/api` (the permit API, sign-in and the Django admin) from Next.js to Django, so the browser sees one site just as it does when published. Change ports with `PORT` / `API_PORT` in `.env`.

Typed help needs a key for the model provider you pick with `AI_PROVIDER` (OpenAI by default, or Anthropic Claude, Google Gemini, OpenRouter, or any OpenAI-compatible server: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`); voice help needs `ELEVENLABS_API_KEY` from the ElevenLabs account that owns the permit agents; uploads go to `artifacts/api-server/private-documents` unless you choose S3 or Google Cloud Storage. For Google sign-in, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` and register `http://localhost:3000/api/accounts/google/login/callback/` as an authorized redirect URI. Everything else works without keys.

## Deploying

- **Your own server:** `deploy/README.md` (Docker Compose with Caddy, Postgres and Redis).
- **Vercel + Supabase:** `deploy/vercel-supabase/README.md`. The resident app runs on Vercel, the database and private file storage on Supabase, and the Django API on a small Docker host (a Render Blueprint is in `render.yaml`). This setup lives on the `vercel-supabase` branch.

> **Not tested.** The Vercel, Supabase and Render setup has never been deployed to real accounts. It was written from the providers' documentation and checked only by the offline test suite, which does not exercise Vercel's build, the proxying of `/api` to the API host, Supabase's connection poolers, or uploads to Supabase Storage. The Docker Compose server setup in `deploy/` is likewise untested on a real server. Treat both as a starting point, and follow the verification list in `deploy/vercel-supabase/README.md` on a first deploy.

## Documentation

- [`docs/OVERVIEW.md`](docs/OVERVIEW.md): what the project is and what it does not do, for City staff and partners.
- [`docs/DEVELOPER-GUIDE.md`](docs/DEVELOPER-GUIDE.md): stack, commands, architecture, API, deployment and environment variables.
- [`docs/OneStopPGH-writeup.docx`](docs/OneStopPGH-writeup.docx): both of the above as one Word file.
- [`docs/README.md`](docs/README.md): index of all documentation.

## Working on it with Codex, Claude Code or another coding agent

Clone the repository and open it in the agent. `AGENTS.md` (read by Codex and most other agents) and `CLAUDE.md` (read by Claude Code) tell it how to set up, run, test and what rules to keep. Nothing here depends on Replit. Typed help works with OpenAI, Anthropic Claude, Google Gemini, OpenRouter or any OpenAI-compatible server through `AI_PROVIDER`.

## What stays on Replit

- The Replit copy keeps running and publishing as before (`.replit`, `artifacts/*/.replit-artifact`, `replit.md`, `scripts/post-merge.sh`). It does not need a `.env`.
- The source PDFs and screenshots in the Replit workspace's `attached_assets/` (about 41 MB) are not in git and never were. Download them from Replit if you want them locally.
- `artifacts/api-server/legacy-exports/` (a one-time reference export of drafts from the retired Express API) is gitignored because it holds resident answers.

## Other branches

The GitHub branch **`express-vite`** keeps the original Express + Vite version of the app, from before the move to Django and Next.js. Check it out if you want to continue on that stack; `main` is the Django + Next.js version.
