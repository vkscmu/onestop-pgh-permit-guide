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
