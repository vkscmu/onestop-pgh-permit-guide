# Complete dates in the voice interview

`apps/permits/prompts/interview_date_policy.txt` is the hosted interviewer date
policy; `extraction_date_policy.txt` holds the separate extraction instructions.

Run `pnpm --filter @workspace/api-server run voice:sync-dates`
(`python manage.py sync_voice_agents dates`) explicitly after changing the
interviewer policy. It reads only the dedicated agent identified in
`apps/permits/services/elevenlabs.py`, replaces a marked policy section
idempotently, and verifies the other conversation and platform settings are
preserved. Add `--check` for a read-only comparison. Do not run it at
startup or automatically when publishing.

Checks:
- `pytest apps/permits/tests/test_voice.py` — deterministic calendar,
  confirmation-index, range and prompt-update checks.
- `node --test tests/voice-agent-date-smoke.test.mjs` — offline live-runner
  guardrails. Both run in `pnpm --filter @workspace/api-server test`.
- `pnpm --filter @workspace/api-server run eval:voice-dates` — paid extraction
  evaluation using ten fictional conversations.
- `RUN_LIVE_VOICE_DATES=1 RUN_LOCAL_VOICE_FIXTURE=1 pnpm --filter @workspace/api-server run test:voice-dates:live corrected-confirmed-date`
  — explicitly opt in to the paid hosted interviewer and real extraction checks
  described below. Without the environment flag it exits nonzero before contacting
  either service. This does not verify microphone input or audio playback.

## Bounded hosted date scenarios

Requires Node 24, the Python environment, the existing ElevenLabs
integration, development database access with the current schema, and the
running API Server workflow. **Exactly one scenario ID is required per
invocation.** There is no default multi-session suite.

The explicit `RUN_LOCAL_VOICE_FIXTURE=1` flag authorizes a short-lived local
development session for the stable fictional resident
`local-voice-date-verifier@example.invalid`. The CLI runs
`python manage.py voice_fixture_session create` (which refuses unless both
flags are set and `DEBUG` is on), checks `/api/auth/user`, then sends the
in-memory session cookie, its CSRF token and `Content-Type: application/json`
on both session and extraction requests. It refuses production mode and only
sends credentials to a fixed allowlist at `http://localhost:80`, with redirects
disabled. It is not a login bypass endpoint and does not change the app's
authentication. This verifies session authentication, not the sign-in form.

The credential is never requested from a resident, printed, put in command-line
arguments, persisted in reports, or sent to ElevenLabs. Its database session
expires after 15 minutes and is deleted on normal/error cleanup. The fixture
identity is deliberately **stable across runs** so its quotas cannot be evaded
by rerunning the CLI. Only its temporary login session is deleted; its usage
rows and reservations are never cleared, shortened, or given higher limits.

Before opening a paid socket the runner also reads the dedicated hosted agent
and verifies (`sync_voice_agents dates --check`) that its prompt contains the
exact policy from `interview_date_policy.txt`. It never updates the
agent or injects a test-only prompt. Policy drift is a failure; use the explicit
maintenance command above only when an intentional policy update is needed.

Choose one of these fictional conversations:

| Scenario ID | Live turn-taking and real extraction requirement |
| --- | --- |
| `missing-years` | Independently ask for each missing year, read back both complete dates, extract June 9–13, 2027 only after confirmation. |
| `corrected-confirmed-date` | Confirm June 9, then accept a correction to June 10. Require a fresh full-date readback and confirmation before asking for the end. Extraction must omit the old and new start both immediately after correction and after readback but before confirmation; final handoff must contain June 10–13. |
| `unknown-withdrawal` | Withdraw the previously confirmed start and leave both dates unknown. Acknowledge the skip, do not demand dates on subsequent turns, identify unresolved dates at review. Real extraction must omit both dates while preserving the fictional contact name. |
| `ambiguous-numeric-date` | Ask for the named month for `03/04/2027`, not assume US order. No extraction while ambiguous or while the clarified April 3 date awaits confirmation. Final handoff must contain April 3–5. |

To rerun just one case, append its ID, for example:

```sh
RUN_LIVE_VOICE_DATES=1 RUN_LOCAL_VOICE_FIXTURE=1 pnpm --filter @workspace/api-server run test:voice-dates:live corrected-confirmed-date
```

Per-invocation ceiling: **one session**, closed after at most **120 seconds**,
plus **at most three extraction requests**, each limited to 90 seconds.
Session authorization and hosted-policy reads have 15-second deadlines. There
are no automatic runner retries; the run stops at the first failure. The real
extraction service retains its own bounded model retry policy.

The production admission policy is unchanged: a resident's issued session
reserves capacity for **26 minutes**, even when the socket closes sooner,
and the same resident has **three sessions per rolling 24 hours**. All four
scenarios therefore require scheduled invocations across at least two rolling
daily windows; wait for reservations to expire between them. Global capacity
may require waiting longer. HTTP 401/403/429 is a blocked run, never a pass;
the runner reports a numeric `Retry-After` when supplied and exits without
retrying, rotating residents, or resetting quotas. Closing the temporary
login session does not release paid capacity. Never run this against production.

Each connection must receive actual `agent_response` events and satisfy the
ordered scenario assertions. A signed URL, open socket, or metadata event alone
can never pass. Every socket closes on success, timeout, early close, malformed
event, or assertion failure. Snapshots use the actual received/sent turns and
are extracted only after closing the paid session.

If only the final interviewer reply fails an assertion, the complete transcript
still receives diagnostic extraction checks before the runner stops. Safe
extraction does **not** turn that failed interview into a pass.

Timestamped JSON evidence is written to ignored
`generated-artifacts/voice-dates/`: status, conversation IDs when available,
fictional transcripts, checkpoint expectations, and extraction results.
Signed URLs and raw network/SDK errors are not stored. These tests do not submit
applications, apply form changes, inspect real resident details, or evaluate
broader permit guidance.

`test:voice-dates` also runs offline harness guardrails: no-opt-in refusal,
real turn boundaries, failure/timeout cleanup, rubric rejection of stale
readbacks/repeated demands, and extraction contract/duplicate handling. Fake
socket results only verify the test harness; they are not live-pass evidence.

## Final admission-contract verification — November 28, 2026

After restarting the API with the merged authentication/reservation protections:

- The documented two-flag, single-scenario command for
  `corrected-confirmed-date` **passed** against the real protected endpoints.
  `/api/auth/user` recognized the temporary fictional session, session issuance
  returned 200, actual interviewer turns required fresh correction readback,
  and all three real extraction requests returned the expected dates/omissions.
  Evidence: `generated-artifacts/voice-dates/live-1795836084820.json`.
- One explicit subsequent invocation was **correctly blocked** with HTTP 429
  and a numeric `Retry-After` (1474 seconds at that instant). It opened no second
  provider conversation and did not retry or clear the first reservation.
  Evidence: `generated-artifacts/voice-dates/live-1795836171806.json`.
- Read-only development checks confirmed **zero remaining fixture login
  sessions**, **one retained session reservation still active**, and **three
  retained extraction usage records with no active extraction leases**.
- `test:voice-dates`: **22 offline checks passed**.
  `pnpm test:intake`: **86 frontend and 50 API checks passed**; ten unrelated
  paid guidance checks remained explicitly skipped. The API suite now includes
  three checks that exercise the live runner's request adapter against the
  actual voice router, including auth/JSON rejection and reservation refusal.
- The initially missing React development dependency for the shared auth hook
  was restored, and the existing development schema was synchronized using the
  project's normal database push command. No production database was touched.

After another project merge, installed dependency links lagged behind the new
lockfile. Installing with `pnpm install --frozen-lockfile` and regenerating with
the matching toolchain restored compatibility without changing the generator
configuration or downgrading validation. The final regression rerun passed
**88 frontend and 50 API checks**, and all **22 date checks** still passed.

The other scenarios were not re-opened under new identities or with shortened
reservations merely to get a same-day full-suite result. Their prior real
date-behavior evidence is separated below. Run them in later permitted windows
with the same stable fixture identity. The unresolved-date final-reminder
failure remains recorded; neither a safe extraction nor authentication success
is counted as a complete interviewer pass.

## Initial date-behavior evidence — November 28, 2026

The expanded checks were exercised against the actual hosted interviewer and
real extraction endpoint before the newly merged authentication/reservation
protections were loaded into the server. **This was not an all-green live run,
and it is not evidence of compatibility with the final admission contract.**

| Case | Observed result |
| --- | --- |
| Missing years | Passed interviewer turn-taking and final extraction: June 9–13, 2027. |
| Previously confirmed correction | Passed. Fresh readback of June 10 requested confirmation before moving on. Both unconfirmed-correction snapshots omitted all date suggestions, including the formerly confirmed June 9. Final extraction returned June 10–13. |
| Unknown/withdrawn dates | The interviewer acknowledged leaving both dates blank and moved on to contact details without repeated demands. Extraction at withdrawal and at the final handoff omitted both dates and preserved `Example Resident`. **The stricter final-reminder assertion failed:** the last reply said “other fields blank” without explicitly identifying the unresolved dates. The interview remains failed, not a full pass. |
| Ambiguous numeric date | Passed. Asked for the month by name for `03/04/2027`, then read back April 3 and waited for confirmation. Ambiguous and unconfirmed snapshots returned no dates; final extraction returned April 3–5. |

An initial correction-case setup also exposed a redundant year question after a
complete `June 9, 2027` utterance. Correction/withdrawal setup now uses the
established split month/day-then-year path to isolate the requested behaviors;
the one-utterance issue is not claimed fixed.

Across the initial and targeted runs, five bounded provider sessions were
opened (including that failed setup) and nine real extraction handoffs were
checked. The unknown-date extraction was resumed from the saved actual
transcript without opening another provider session; its supplemental evidence
is `generated-artifacts/voice-dates/unknown-handoff-supplement.json`. Normal
timestamped reports remain in the same ignored directory. The runner now also
checks extraction automatically after a failed final reply while retaining the
interview failure.

The API workflow restarted cleanly and `/api/healthz` returned `{"status":"ok"}`.
No hosted prompt, privacy setting, call limit, or application behavior was
changed to obtain these results. Microphone/speaker verification remains
separate.

## Previous verification: original happy path passed

After the user changed the existing integration to a different ElevenLabs
account, the original agent returned 404. The user explicitly approved
creating a dedicated permit agent in the new account. The app now uses
`agent_8201m8092jcee49at696t871x076`; the account's other agents were not changed.

The new agent was created from the previously read-back conversation
configuration and its auth, privacy, call-limit, and override settings.
All five configuration groups were compared exactly after creation:
the prompt/date policy and voice are unchanged, authentication remains
required, voice recording is disabled, audio/transcript deletion stays
enabled with one-day retention, and call limits remain 3 concurrent / 50
daily. Account-specific webhook IDs were not copied.

Verification after switching the app to the new agent:

- `node artifacts/api-server/tests/voice-agent-date-smoke.mjs` — **passed**.
  The interviewer asked for the missing start year, confirmed June 9, 2027,
  independently asked for the missing end year, confirmed June 13, 2027,
  and directed the resident to review. The real extraction endpoint returned
  `startDate: "2027-06-09"` and `endDate: "2027-06-13"`.
- A separate live audio-mode connection received both an `agent_response`
  and nonempty generated audio. Conversation:
  `conv_1201m809478hecas4zvnv4794m3y`.
- `pnpm --filter @workspace/api-server run test:voice-dates` — all five
  deterministic checks passed. The earlier ten-conversation extraction
  evaluation was not rerun; the live smoke test exercised extraction.

These are real provider conversations, not signed-URL-only checks.
They do **not** establish browser microphone capture or speaker playback.
No form fields are automatically applied by these checks.

## Historical investigation: original account

The follow-up live run of
`node artifacts/api-server/tests/voice-agent-date-smoke.mjs` still exited 1:
the socket opened, then closed with code 3000 before any agent response.
ElevenLabs recorded conversation `conv_8201m7ygt962f279321ts1jk95br`
as failed with duration 0 and `call_initialization_error`, with the same
"The AI agent you are trying to reach is not available." reason.

Read-only checks through the existing integration confirmed:

- The dedicated agent is unarchived, has no ban, and neither voice safety
  block is set.
- Its unarchived Main branch receives 100% of traffic and has no draft.
- The configured premade voice is accessible.
- Agent limits remain 3 concurrent calls and 50 daily calls. The available
  conversation list contained 8 done and 7 failed calls, none in progress;
  this is not proof of remaining workspace quota or internal concurrency.
- Subscription lookup is denied because the integration key lacks
  `user_read`. Account credits, entitlement, and workspace limits therefore
  remain unverified. Do not treat that permission error as evidence that
  the conversation permission is missing.
- The US provider status page reports operational. Its November 18–19
  incident write-up describes stale concurrency counters rejecting new
  conversations, but that does not establish the cause of this failure:
  https://status.elevenlabs.io/united-states/incidents/01M7QMQH05JXV3SKSM1H6PJZD2/write-up

No hosted settings or credentials were changed during that read-only
investigation. The original account's initialization failure was not
resolved or attributed to a proven cause. The user-approved account switch
and dedicated-agent creation above restored live interviews instead.
