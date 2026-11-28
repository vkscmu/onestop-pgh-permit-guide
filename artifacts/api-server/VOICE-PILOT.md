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
Django migrations own these tables; the dev server and the post-merge script
run `python manage.py migrate`.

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

## Operator capacity view

Operators open `/operator/voice` in the permit guide (API:
`GET /api/operator/voice-capacity`). Access requires login and an account ID
listed in the comma-separated `VOICE_OPERATOR_IDS` setting; when it is unset,
nobody is an operator. A signed-in non-operator sees their own account ID so an
administrator can add it.

The view shows, per operation: rolling 24-hour usage and remaining pilot total,
active reservations, when the next daily slot and next concurrent slot return,
and hourly activity. "Running low" means 20% or less of the pilot total remains.
It is read-only and does not change any quota.

Rejections are recorded in `voice_events` with only operation, outcome, reason
and time (no account ID, transcript, audio, or signed URL), kept for 7 days:

- `local_limit`: our admission refused the request before any provider call
  (`pilot_daily`, `pilot_concurrent`, `resident_daily`, `resident_active`).
  Pilot-wide reasons win when several apply.
- `provider_failure`: our limits admitted the request but ElevenLabs/OpenAI then
  refused (`provider_rate_limited`, HTTP 429), errored (`provider_error`), or
  timed out (`provider_timeout`). Resident disconnects and storage outages are
  not counted as provider failures. These attempts still consume quota.

Verification: `pytest apps/permits/tests/test_voice.py` (from `artifacts/api-server`).
The concurrency checks run real simultaneous requests against the PostgreSQL
test database and make no paid provider calls.
