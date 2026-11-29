---
name: AI help gate and admin access
description: Why typed AI help requires sign-in and how admins are identified
---
Typed AI help requires sign-in; guests keep browsing, simulators and local checks. Signup requires an access code. Usage logs are counts only.
**Why:** the owner wants no one running the demo without access, to save tokens.
**How to apply:** staff = `is_staff` or `STAFF_USER_IDS` (id allowlist like voice operators; email allowlisting rejected because email is unverified). Staff routes stay out of the OpenAPI spec. Existing backend tests use an autouse fixture that turns the gate off.
