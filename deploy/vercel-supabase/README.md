# Deploy on Vercel + Supabase (+ a host for the Django API)

```
Browser ──> Vercel (Next.js, your domain)
              └─ /api/*  is proxied to  ──> Django API (Render, Railway, Fly... any Docker host)
                                                ├─ Supabase Postgres  (DATABASE_URL)
                                                └─ Supabase Storage   (S3-compatible, private bucket)
```

**Why three pieces.** Vercel runs the Next.js resident app well, but the Django API is a long-running Python service (Daphne, Celery) and does not fit Vercel's serverless functions. Supabase supplies the database and file storage. The API therefore runs on a small Docker host. The browser still sees **one origin** (your Vercel domain) because Vercel forwards `/api/*` to the API, so sign-in cookies and CSRF work exactly as they do locally and on Replit.

Supabase is used for the database and file storage only. Sign-in stays with Django (email and password, optional Google); it is not Supabase Auth.

> **Not tested.** This setup has never been deployed to real Vercel, Render or Supabase accounts, because none are available in the build environment. It was written from the providers' documentation. The offline tests cover the Django settings and storage code, but not Vercel's monorepo build, the proxying of `/api` from Vercel to the API host, Supabase's connection poolers, or browser uploads to Supabase Storage. Expect to adjust something on the first deploy, and work through "Verify the first deploy" below. Please report or fix what you find.

## 1. Supabase

1. Create a project. Choose a strong database password.
2. **Database:** Project Settings > Database > Connection string. Use the **Session pooler** string (port 5432), which suits a long-running server. Use it as `DATABASE_URL`. If you must use the **Transaction pooler** (port 6543), also set `DB_TRANSACTION_POOLER=True`. Add `?sslmode=require` if the string lacks it.
3. **Storage:** create a **private** bucket (for example `permit-documents`). Then Project Settings > Storage > S3 Connection: copy the endpoint and region, and create an access key pair.
4. Do not enable public access on the bucket: residents' uploads are private and served by short-lived signed links.

## 2. The API host (Render shown; the repo's `render.yaml` is a Blueprint)

1. In Render choose New > Blueprint, point it at this repository and the `vercel-supabase` branch. It builds `artifacts/api-server/Dockerfile`.
2. Fill in the values it asks for:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Supabase connection string from step 1 |
| `ALLOWED_HOSTS` | the API's own host (for example `onestoppgh-api.onrender.com`) **and** your site's host (for example `permits.example.org`) |
| `FRONTEND_URL` | `https://permits.example.org` (your Vercel domain) |
| `CSRF_TRUSTED_ORIGINS` | `https://permits.example.org` |
| `S3_ENDPOINT_URL` | `https://<project-ref>.supabase.co/storage/v1/s3` |
| `S3_REGION` | the region Supabase shows |
| `DOCUMENT_BUCKET` | your bucket name |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | the Supabase S3 access key pair |
| `AI_PROVIDER` and its key | `openai`, `anthropic`, `gemini`, `openrouter` or `custom`, plus `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` |
| `ELEVENLABS_API_KEY` | optional, for voice help |
| `STAFF_USER_IDS` | optional, account ids allowed into `/operator/admin` |

`SECRET_KEY`, `DEBUG=False`, `USE_X_FORWARDED_HOST=True` and `SIGNUP_REQUIRES_ACCESS_CODE=True` are already set by the Blueprint. The container runs migrations when it starts, which creates the tables in Supabase.

3. Create the first admin from the host's shell: `python manage.py createsuperuser`.

## 3. Vercel

1. Import the repository. Set **Root Directory** to `artifacts/permit-guide` and turn on "Include source files outside of the Root Directory" (the app uses the shared packages in `lib/`). The included `vercel.json` sets the install and build commands.
2. Set one environment variable: `API_PROXY_URL` = the API's address, for example `https://onestoppgh-api.onrender.com` (no trailing slash). It is read at build time, so redeploy after changing it.
3. Add your domain in Vercel, and use that same domain for `FRONTEND_URL` and `ALLOWED_HOSTS` above.

## 4. Verify the first deploy

- `https://<your domain>/api/healthz` answers.
- Create an access code at `/operator/admin` (sign in as the superuser), then sign up with it and sign in.
- Start a project, save it, reload: the answers persist (Supabase Postgres).
- Attach a small file and download it again (Supabase Storage). If the browser upload is blocked, check the bucket and your S3 key; uploads go straight from the browser to Supabase.
- Ask the typed helper a question (the model provider key works).

## Notes

- **Cost control.** Typed help needs sign-in and signup needs an access code, so strangers cannot spend your AI budget.
- **Direct API address.** The API is also reachable at its own host name. That is why `USE_X_FORWARDED_HOST` is on and the host list includes both names. Keep `ALLOWED_HOSTS` to exactly those two.
- **Free tiers sleep.** A sleeping API makes the first request slow. Use an always-on instance for a pilot.
- **No Redis needed** for one API instance: background work runs in-process and websockets use memory. Add `REDIS_URL` if you run more than one instance.
- **Demo without sign-in** is a separate branch (`demo`) and must not be deployed publicly with real keys.
