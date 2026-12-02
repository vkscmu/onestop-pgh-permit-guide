# OneStopPGH

*A practice guide for Pittsburgh permit applications*

Project overview for City staff and partners. Developers: see [DEVELOPER-GUIDE.md](DEVELOPER-GUIDE.md). This is a practice tool. It is not an official City system, and nothing in it is filed, paid, verified or approved.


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
- Six newer workflows that share one simulator page
- "Do I need a permit?" screening

The screening step follows a residential decision diagram supplied by the project owner: City jurisdiction first, then residential scope, then special cases, then combining the answers per item of work. It does not treat a "Pittsburgh" mailing address as proof that a property is within City jurisdiction. Where a permit may not be needed, it refers residents to the City's "Work Not Requiring a Permit" page, and it refers anything it cannot settle back to the City.

## How a practice session works
- **Guided intake.** Contact information comes first, then short steps, with examples and field-level help.
- **Typed and spoken help.** Answers given by typing or by voice are proposals. The resident reviews each one before it fills a field.
- **Voice dates.** A spoken date must include month, day and four-digit year, and is read back in full for confirmation before it is accepted.
- **Saved work.** Signed-in residents keep named projects, with protection against overwriting newer answers from another device. Guests can browse and use the simulators, and their drafts stay in their own browser.
- **Supporting files.** Residents can attach files to a project. They are private to the resident who added them.

## Reference packet

Residents can download a PDF and a JSON copy of their current answers. These exist to help them copy answers into the official City portal. Both are marked "Reference only, not submitted". Both say that portal import or acceptance is unconfirmed, and that downloading does not submit anything, pay anything, verify licenses or accept attestations. Attachments appear as metadata only, never as file contents. The PDF is also meant to be usable with a screen reader; a fully tagged PDF is a proposed follow-up.

## Guardrails
- AI guidance is practice help. It is not official City verification, an exemption decision, an approval, a payment or a submission.
- Guests can browse and use the simulators. Typed AI help requires sign-in, and paid voice help requires sign-in.
- Signup requires an access code, which staff create.
- Staff have an admin page for access codes, AI usage and pausing or restoring accounts.
- Usage logs keep counts only. They do not store what residents typed or said.
- Voice capacity is limited and reserved conservatively, and operators see aggregate numbers with no account identities.

## Source material

The guidance is built from the City's published applicant guidance. The project keeps a dated register of those sources and uses each document's own heading for its date, not its file name, because several files named for 2026 are headed January 2025. The EZ Mechanical and EZ Electrical captures that informed the simulators were filled with throwaway values and never reached the Finish page, so the project does not claim to know those fee or finish steps.

## Open items
- Whether and how the City wants to confirm or endorse the guidance shown to residents.
- Who in the City should receive staff access to the admin page.
- A pilot plan: who tries it first, what feedback to collect, and how long it runs.
- The server deployment setup and the Vercel + Supabase deployment setup in the developer guide have not been tested on real accounts or a real server.
