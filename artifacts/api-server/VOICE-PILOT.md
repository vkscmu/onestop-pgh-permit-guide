# Voice pilot safeguards

Voice session issuance and transcript extraction require the existing resident
login. Form entry, local validation, and typed guidance remain anonymous.

Limits are rolling 24-hour windows, not calendar days:

| Operation | Per resident | Pilot total | Concurrent reservations |
| --- | ---: | ---: | ---: |
| Signed voice connection | 3 | 20 | 2 |
| Answer review | 10 | 100 | 4 |

Limits count attempts, including failed or cancelled upstream calls. This is
intentional: a lost response does not prove that the provider did no work.
Requests denied before reservation do not consume quota. PostgreSQL serializes
admission across all API processes; unavailable storage fails closed for voice.
Apply the schema with `pnpm --filter @workspace/db run push` before starting the
changed server. The existing post-merge script already runs this command.

The browser connects directly to ElevenLabs. A signed connection URL can remain
usable for 15 minutes and the hosted agent limits calls to 10 minutes. We reserve
26 minutes from issuance, including a margin for issuance latency. We do not
cache or reissue signed URLs, and do not trust browser disconnect notifications
to free paid-call capacity. Changing the hosted agent's maximum duration or
provider URL lifetime requires increasing this reservation accordingly.
Provider-side authentication, daily/concurrency limits, and maximum call duration
must remain enabled; application limits are an additional layer, not a replacement.
Other consumers of the same provider account may still exhaust its allowance.

Extraction request leases last 150 seconds as crash recovery. Response completion
or disconnect releases that lease exactly once and aborts the upstream request.
Daily usage remains counted. The provider may already have billed partial work
before receiving cancellation.

429 responses supply `Retry-After` in seconds and a human-readable wait. Session
and review cooldowns are separate in the UI, so a rejected reconnect does not
block review of an existing transcript. The UI prevents simultaneous start/review
actions and does not automatically retry paid mutations. Server reservations
also protect across tabs, reloads, reconnects, and application restarts.

Usage records contain only account ID, operation, timestamps, and a random ID.
No transcripts, audio, provider credentials, or signed URLs are stored there.
Expired usage is pruned during admission. Existing transcript storage in the
browser is unchanged.

Verification: `pnpm --filter @workspace/api-server run test:voice-budget`.
These tests use an isolated temporary PostgreSQL schema and no paid provider calls.
