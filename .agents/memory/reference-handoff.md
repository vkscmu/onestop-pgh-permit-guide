---
name: Resident reference handoff
description: Purpose and limits of the shared PDF and JSON output across permit simulators.
---
The user wants a main landing page to choose a simulator, then a PDF and
JSON at the end. The PDF should show field labels and their answers so
residents can refer to it while filling out the official portal. The JSON
may be uploaded alongside the PDF “if they accept it.”

**Why:** The requested output helps residents transfer their own answers;
it is not a request to invent a City import format or official submission.

**How to apply:** Keep PDF and JSON based on the same current-answer
snapshot. Make incomplete exports available even when an official-flow
step is blocked. Clearly distinguish that practice handoff from the
uncaptured City Finish step. State that portal acceptance/import
compatibility remains unconfirmed, and do not imply that downloading
submits, pays, verifies licenses or accepts real attestations.

Export attachment metadata only, not uploaded file bytes, private paths,
signed URLs, or account identifiers. Personal information in entered
answers belongs in the user's requested download, with a sharing warning.

**Why:** The files may be shared outside this app; internal account/storage
references do not help someone complete the official form.

**How to apply:** Explicitly select exported fields and metadata rather
than serializing an entire database or account-draft record.
