# Complete dates in the voice interview

`src/lib/voice-date-policy.ts` contains the hosted interviewer date policy and
the separate extraction instructions.

Run `pnpm --filter @workspace/api-server run voice:sync-dates` explicitly after
changing the interviewer policy. It reads only the dedicated agent identified
in `voice-agent.ts`, replaces a marked policy section idempotently, and verifies
the other conversation and platform settings are preserved. Do not run it at
startup or automatically when publishing.

Checks:
- `pnpm --filter @workspace/api-server run test:voice-dates` — deterministic
  calendar, confirmation-index, range, and prompt-update checks.
- `pnpm --filter @workspace/api-server run eval:voice-dates` — paid extraction
  evaluation using ten fictional conversations.
- `node artifacts/api-server/tests/voice-agent-date-smoke.mjs` — paid live
  interviewer check using text-only turns and the real transcript handoff.
  This does not verify microphone input or audio playback.

## Latest verification: live interview passed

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
