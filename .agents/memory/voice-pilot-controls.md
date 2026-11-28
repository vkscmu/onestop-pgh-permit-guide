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
