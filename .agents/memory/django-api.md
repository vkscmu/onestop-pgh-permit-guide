---
name: Django API operations
description: Durable rules for the Django API that replaced Express (schema ownership in production, logging, sign-in).
---
Production schema is Publish-managed; production startup must not run `migrate`.

**Why:** the database already had tables before the Django cutover, and Replit
does not support converting such projects to app-owned migrations. Publish
copies the schema (not `django_migrations` rows), so a startup `migrate`
would try to recreate existing tables and the app would not start.

**How to apply:** dev and post-merge run `migrate`; never add it to the
production run command or target the production database with it. Avoid
data migrations (RunPython) that production would need, because they never run there.

Keep the `httpx`/`httpcore` loggers at WARNING.

**Why:** at INFO they log full request URLs, which printed a signed storage
upload URL and object name during the storage smoke check.

**How to apply:** any new HTTP client logging must not emit URLs, keys or signed links.

Sign-in is allauth headless (email + password; Google only when both credentials
are set). Pilot accounts from Replit sign-in were deliberately not migrated.

**Why:** the user chose not to carry over pilot accounts; matching by unverified
email could hand drafts to the wrong person.
