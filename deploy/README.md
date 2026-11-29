# Deploying to your own server

Needs a Linux server with Docker, a domain pointing at it, and ports 80 and 443 open.

1. `cp deploy/server.env.example deploy/server.env` and fill it in.
2. From the repository root:
   `docker compose -f deploy/docker-compose.server.yml --env-file deploy/server.env up -d --build`
3. Create the first admin (the backend login):
   `docker compose -f deploy/docker-compose.server.yml --env-file deploy/server.env exec api python manage.py createsuperuser`
   (it asks for an email and password).

Where things are, for `SITE_ADDRESS=permits.example.org`:

| What | Address |
| --- | --- |
| Resident app | https://permits.example.org/ |
| Backend API | https://permits.example.org/api/ (health check: `/api/healthz`) |
| Django admin | https://permits.example.org/`ADMIN_URL` (default `api/admin/`) |
| Staff page (codes, usage) | https://permits.example.org/operator/admin |

The superuser from step 3 signs in on the normal sign-in page and can open both admin pages.
Back up the `postgres_data` and `private_documents` volumes.
