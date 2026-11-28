# Account drafts

Each account has one current practice draft, using the same owner-scoped record
as supporting files. Form answers and current step now save to PostgreSQL.
Helper transcripts remain in browser session storage.

Django migrations own the draft and document tables. Drafts saved by the
retired Express API were not carried over to Django accounts; a one-time
reference copy can be written with `python manage.py export_legacy_drafts`
(to the gitignored `legacy-exports/`).

GET `/api/permit-draft` reads the authenticated account only, without caching.
PUT requires a valid session, Django's CSRF token, the same custom write
header as documents, and the revision read earlier. An atomic revision
comparison returns 409 for stale writes. There is no client-supplied owner or draft ID.

The frontend debounces saves, preserves an owner-scoped browser recovery copy,
warns on leaving with pending account changes, and offers explicit choices for
guest import and conflicting versions. Failed saves never claim account success.
Contact form email is application data, not a login identity or email-link flow.

Old browser snapshots with numeric step indices are mapped by their old meaning
to the contact-first order; new snapshots use stable step IDs.

Verification:
- `pnpm --filter @workspace/permit-guide test`
- `pytest apps/permits/tests/test_drafts.py` (from `artifacts/api-server`)
- `pnpm run typecheck`

The API tests use fictional accounts in a throwaway test database and do not
install test authentication in the running application.
