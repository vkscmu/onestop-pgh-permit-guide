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

Latest verification: the deterministic and extraction evaluations passed.
The hosted policy update was read back and unrelated settings compared
successfully. The live websocket check was blocked by ElevenLabs closing
with code 3000, “The AI agent you are trying to reach is not available,”
before any interviewer response, in both audio and text-only modes.
Do not count that as a passing live interview check.

## Availability investigation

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

No hosted agent settings, privacy settings, voice, limits, or credentials
were changed. Availability remains unresolved, and the live date-policy
check has **not passed**.

Next action: the account owner should check Agents credits/limits in
ElevenLabs and enable `user_read` on the existing integration key if account
diagnostics are desired (never paste the key into chat). If the account is
eligible, ask ElevenLabs support to inspect the failed conversation above,
including internal availability and stale concurrency state. Keep the
existing agent and rerun the live smoke test after availability is restored.
