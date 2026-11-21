# Account drafts

Each account has one current practice draft, using the same owner-scoped record
as supporting files. Form answers and current step now save to PostgreSQL.
Helper transcripts remain in browser session storage.

The existing database push adds nullable JSON snapshot/update time and a default
revision of zero to existing draft records, without removing files. Standard
post-merge setup already applies this schema change.

GET `/api/permit-draft` reads the authenticated account only, without caching.
PUT requires a valid session, the same custom write header as documents, and
the revision read earlier. An atomic revision comparison returns 409 for stale
writes. There is no client-supplied owner or draft ID.

The frontend debounces saves, preserves an owner-scoped browser recovery copy,
warns on leaving with pending account changes, and offers explicit choices for
guest import and conflicting versions. Failed saves never claim account success.
Contact form email is application data, not a login identity or email-link flow.

Old browser snapshots with numeric step indices are mapped by their old meaning
to the contact-first order; new snapshots use stable step IDs.

Verification:
- `pnpm --filter @workspace/permit-guide test`
- `pnpm --filter @workspace/api-server exec vitest run --config vitest.config.ts tests/permit-draft.test.ts`
- `pnpm run typecheck`

The API test uses isolated fictional accounts in the development database and
cleans up only its own records. It does not install test authentication in the
running application.
