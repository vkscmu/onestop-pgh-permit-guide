---
name: Permit intake scope
description: Product intent and limits for the Pittsburgh permit-intake proof of concept.
---
The user wants a proof of concept because residents struggle with the existing online system and incomplete forms cause a backlog. Each field should have AI guidance that understands the answer and advises on corrections, with a sample form side by side and a help agent.

**Why:** The goal is simpler, more complete intake rather than reproducing the complex wizard.

**How to apply:** Preserve short steps, contextual examples, and field-specific help as the product develops.

Help residents avoid starting an unnecessary permit application, not just complete whichever simulator they opened.

**Why:** The user asked the agents to direct residents whose work might not need a permit to the City's “Work Not Requiring a Permit” page.

**How to apply:** Screen early using relevant project details and refer potential exemptions to the official page. Do not turn advisory screening into an official exemption decision or assume no building review means no zoning or right-of-way approval.

Permit-need screening is a separate typed-and-voice conversation before choosing an application, not another application to complete.

**Why:** The user asked for a “Do I need a permit?” page whose agents refer residents to the right existing simulator.

**How to apply:** Recommend relevant simulators for resident review without changing their saved answers. A mixed project may need more than one review; unsupported work should go to the responsible agency rather than a forced simulator.

Use the resident-supplied residential decision diagram as the screening flow for both typed and voice permit-check agents, subject to current official guidance.

**Why:** The user supplied the diagram and chose “Update the permit-check agents.” It starts with City jurisdiction and residential scope, handles special cases, then repeats and combines results for every work item.

**How to apply:** Keep zoning-only BDA distinct from building review and complete BDA exemption. The diagram is not independent authority for a legal threshold; refer gaps or conflicts to the City instead of silently extending an exemption.

Spoken answers must be reviewed before filling form fields.

**Why:** The user selected review-before-filling rather than automatic updates.

**How to apply:** Voice mode proposes editable changes and requires explicit confirmation; do not silently apply extracted answers.

Spoken start and end dates must include month, day, and a four-digit year and be confirmed after a full-date readback.

**Why:** The user requested complete dates, and the approved scope requires clarification instead of guessing missing years or ambiguous date order.

**How to apply:** Apply this to both the hosted interviewer and the separate extraction agent. Unknown dates may remain blank while the resident reviews other answers.

Keep helper conversations in the browser session for now, including when the resident clicks away during processing.

**Why:** The user reported losing the conversation after closing the helper during review and explicitly requested session storage.

**How to apply:** Preserve transcripts and review work without introducing long-term server-side conversation storage. Closing the helper may stop the microphone, but must not discard a pending review.

Contact information comes first, and signed-in residents must be able to save incomplete form answers and return on another device.

**Why:** The user said “the contact info needs to go up front, not the end” and chose signed-in account saving so residents can draft and come back.

**How to apply:** Support separate named project drafts per account, each with its own answers and supporting files. Preserve guest browser drafts, ask before replacing a project's account answers with browser answers, and prevent stale-device overwrites. Chat remains session-only and must not mix projects; clearing form answers must not silently delete attachments.

The user explicitly wants a real back-and-forth voice agent, not a recording/transcription wrapper. A separate agent should receive the conversation context and suggest form answers for review.

**Why:** The user rejected the single-recording implementation as not a real voice agent.

**How to apply:** Preserve continuous conversational turn-taking, follow-up questions and context. Keep the live interviewer separate from form extraction and keep all form writes behind review.

The supplied DOMI process guide dates to May 2020. Treat it as historical process guidance, not authoritative current requirements. AI can assess clarity and plausibility but cannot verify city records or approve permits without integrations.

**Why:** The proof of concept must not mislead residents about current requirements, GIS verification, or official submission.

**How to apply:** Label the prototype and its examples, distinguish draft checks from verified facts, and obtain current city guidance before a real pilot.

County GIS record matching must remain separate from the AI assistant's plausibility assessment. Do not treat a postal address saying “Pittsburgh” as evidence that a work site is inside the City of Pittsburgh.

**Why:** Live county research found identically named street addresses in Pittsburgh and other municipalities. County coverage is broader than city permit jurisdiction, and a valid property record does not establish jurisdiction for proposed right-of-way work.

**How to apply:** Preserve municipality labels and require resident selection rather than silently accepting the first result. Keep manual fallback; a missing address point does not prove a parcel does not exist.
