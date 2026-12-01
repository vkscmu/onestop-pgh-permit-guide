# OneStopPGH: a practice guide for Pittsburgh permit applications

*Project overview for City staff and partners*

## Summary

OneStopPGH lets residents practice a permit application before they file the real one. It walks them through the questions in short steps, with examples and help on every field, and gives them a reference copy of their answers to use when they apply through the City's own portal. It does not file, pay for, verify or approve anything.

## The problem it addresses

- Permit forms are long, technical and unfamiliar.
- Residents are often unsure which permit they need.
- Mistakes tend to surface only after the real application has been filed.

## What residents can do

Residents can practice these workflows, and screen whether they need a permit at all:

- EZ Building
- Right-of-way
- EZ Mechanical
- EZ Electrical
- "Do I need a permit?" screening

The screening step does not treat a "Pittsburgh" mailing address as proof that a property is within City jurisdiction. Where no permit is needed, it points residents to the City's "Work Not Requiring a Permit" page.

## How the practice session works

- **Guided intake.** Contact information comes first, then short steps, with examples and field-level help.
- **Typed and spoken help.** Answers given by typing or by voice are proposals. The resident reviews each one before it fills a field.
- **Voice dates.** A spoken date must include month, day and four-digit year, and is read back in full for confirmation.
- **Saved work.** Signed-in residents keep named projects. Guests can browse and use the simulators, and their drafts stay in their own browser.

## Reference packet

Residents can download a PDF and a JSON copy of their current answers. These exist to help them copy answers into the official City portal. Both are marked "Reference only, not submitted", and both say that portal import or acceptance is unconfirmed and that downloading does not submit anything, pay anything, verify licenses or accept attestations.

## Guardrails

- AI guidance is practice help. It is not official City verification.
- Guests can browse and use the simulators. Typed AI help requires sign-in, and paid voice help requires sign-in.
- Signup requires an access code, which staff create.
- Staff have an admin page for access codes, AI usage and pausing accounts.
- Usage logs keep counts only. They do not store what residents typed or said.
- Uploaded supporting files are private to the resident who added them.

## For operators

The project is a Next.js resident app and a Django backend. It can run on a laptop with no sign-in (`pnpm dev:demo`), or on a server using the Docker setup in `deploy/`. The server setup has not yet been tested end to end.

## Open items

- Whether and how the City would want to confirm or endorse the guidance shown to residents.
- Who in the City should receive staff access to the admin page.
- A pilot plan: who tries it first, and what feedback to collect.
