# OneStopPGH Permit Practice Guide: instructions for Codex and other coding agents

**Read `CLAUDE.md` first.** It is the single source of truth for commands, repository map, architecture decisions and product rules, and it is not specific to Claude: every instruction in it applies to you. This file only adds what an agent starting from a fresh clone needs. Do not copy CLAUDE.md into this file; update CLAUDE.md instead so the two never disagree.

## First run on a fresh clone

1. Needs Node 24, pnpm 10, and `uv` (Python 3.12+). No Docker, no Replit account.
2. `pnpm bootstrap` (installs Node packages and the Python environment in `artifacts/api-server/.venv`).
3. `cp .env.example .env`. Leave everything blank to start: SQLite, local file storage, no AI, no voice.
4. `pnpm dev:demo` for a no-sign-in demo, or `pnpm dev` for the normal sign-in version. Open http://localhost:3000.
5. Before calling work done, run `pnpm check` (typecheck, lint, all offline tests, `/api` proxy check).

## Choosing a model for typed help

Set `AI_PROVIDER` in `.env` to `openai` (default), `anthropic`, `gemini`, `openrouter` or `custom`, and set only that provider's key (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, or `AI_API_KEY` plus `AI_BASE_URL` for any OpenAI-compatible server such as Ollama). `AI_MODEL` overrides the provider's default model. The code is `artifacts/api-server/apps/permits/services/ai.py`. Voice help is separate and needs ElevenLabs.

## Rules that are easy to break

- Practice only: never imply anything is filed, paid, verified or approved by the City.
- Do not edit generated files by hand: the API client under `lib/api-client-react` (regenerate with `pnpm --filter @workspace/api-spec run codegen`) and `apps/permits/data/workflows.json` (regenerate with `pnpm --filter @workspace/api-server run workflows:export`).
- Django migrations own the schema. Do not add data migrations.
- Never log or commit secrets, signed URLs or resident text. Real keys go in `.env`, which Git ignores.
- Tests that cost money or call outside services are opt-in (see CLAUDE.md); never add them to `pnpm test`.
- Do not force-push, and leave the `express-vite` branch alone.

## Branches

`main` is the product. `demo` signs every visitor in automatically for demos. `vercel-supabase` adds Vercel, Supabase and Render deployment files (`deploy/vercel-supabase/`, `render.yaml`, `artifacts/permit-guide/vercel.json`). `local-demo` and `server-deploy` track `main`. Make changes on `main` and merge them into the others.
