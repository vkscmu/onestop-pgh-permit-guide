---
name: Live voice verification limits
description: Distinguish real agent verification from synthetic browser audio checks.
---
The automated browser can open an ElevenLabs websocket and receive agent messages while its AudioWorklet module loader remains unresolved. A synthetic microphone alone does not prove live browser audio works.

**Why:** The automated browser had no microphone; even a fresh synthetic stream for each getUserMedia request could not complete audio setup. A standalone AudioWorklet probe also hung.

**How to apply:** Check audio capability before opening paid sessions, report browser-audio verification limits honestly, and verify conversation memory and transcript extraction separately through actual provider sessions. Do not call an API-only test an end-to-end voice test.

Management API access and signed-URL issuance do not establish live agent
availability, and missing account-read permission does not establish
missing conversation permission.

**Why:** A valid private agent and accessible voice can still fail during
provider-side conversation initialization while account diagnostics are
separately permission-limited.

**How to apply:** Use actual response events as the live-pass criterion.
Inspect failed conversation metadata through the integration without
reading credentials; leave quota and entitlement unverified if account
read access is denied. Do not replace the agent or loosen privacy/limits
to work around an unexplained initialization failure.

The user switched the ElevenLabs integration to another account and
explicitly approved creating a dedicated permit interviewer there,
preserving the prior interview and privacy configuration.

**Why:** The new account could not access the original permit agent.
Its unrelated existing agents must not be repurposed.

**How to apply:** Keep permit interviewing separate from the account's
other agents. Account changes require checking access to the dedicated
agent, not assuming a valid integration key migrates agent resources.

Keep live verification read-only with respect to hosted interviewer settings.
A request to extend verification is not a request to update the hosted prompt
until a run passes.

**Why:** Verification must preserve evidence of the interviewer's actual
behavior, including failures outside the primary happy path.

**How to apply:** Retain failing behavioral assertions and distinguish safe
extraction from a fully passing interview. Report observed gaps rather than
silently synchronizing or overriding the hosted prompt.
