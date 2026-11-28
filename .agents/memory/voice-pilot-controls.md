---
name: Voice pilot cost controls
description: Why voice access uses resident login and conservative connection reservations.
---
Require the existing resident login for paid voice operations, not anonymous form
entry or typed guidance.

**Why:** Durable account-based quotas are harder to bypass than browser cookies;
the public pilot needs cost protection without gating the basic permit form.

**How to apply:** Do not extend the voice-only login requirement to the whole guide.

Do not free a paid voice reservation merely because the browser says it disconnected.

**Why:** Provider calls run directly from the browser and signed connection URLs
can outlive the HTTP request. Releasing on client assertion permits repeat issuance.

**How to apply:** Keep reservation duration at least as long as signed URL validity
plus maximum hosted call duration, with issuance margin. Revisit it if provider
settings change; extraction HTTP leases can release independently on disconnect.

Operator capacity monitoring stays aggregate: rejection/failure events carry no account ID,
and operators are named explicitly by account ID (fails closed when unset).

**Why:** the task required showing capacity without exposing resident identities;
there is no role system, so an explicit allowlist is the least-privilege option.

**How to apply:** never add resident columns to the event log or the operator API;
only count provider failures after admission and when the resident did not disconnect.
