# EZ Mechanical and EZ Electrical simulators

Sources: the user's **OneStopPGH EZ Mechanical Replit Reference** and
**OneStopPGH EZ Electrical Replit Reference** PDFs, captured November 27, 2026.
Both contain searchable field inventories and screenshots.

The user clarified that entered example values were used only to expose
the fields. They are not defaults, eligibility criteria, or real proposed
work. New drafts start empty; source applicant names, property, value and
City draft numbers are not copied into them.

## Observed field coverage

Both: Structure Type (three exact choices), Total Project Value, property
search, selected parcel grid with Parcel Number / Address / Net Acres,
Display Address, single work-scope buttons, read-only scope summaries,
and City License Number search.

Electrical alone adds **Duquesne Light Look Up Number (SPID #)**.

Mechanical scope buttons:
- HEATING/VENTILATION SYSTEM
- MECHANICAL EQUIPMENT - EXTERIOR

Electrical scope buttons:
- REPLACEMENT OF DEVICES/FIXTURES
- POWER AND LIGHTING
- ROOF MOUNTED SOLAR
- SERVICE RECONNECT

Generated summaries reproduce the observed portal defaults rather than
pretend to describe real construction. Heating's Work Scope dash and
mechanical exterior's electrical-sounding Work Description are preserved
with explanations, not interpreted as extra requirements.

Only electrical device/fixture replacement showed **Enter Non-Contractor
Applicant**, revealing **Self Performance Attestation** and hiding the
license lookup. The exact attestation text is shown unchecked. It is
practice only, never accepted as an official statement. Neither mechanical
scope showed this route. Other structure-type branches were not captured.

## Intentional limits

Both references stopped at incomplete **License Selection**. No Finish
page, final fees, payment, or final submission controls were captured.
Both simulators retain that blocker. Typing a license number or checking a
practice attestation cannot invent the missing workflow.

There is no connected license verification or assignment service.
The local search interaction must state this explicitly; a valid-looking
format is not an active license or approved contractor. No contractor is
assigned and no confirmation notification is sent.

County property search is read-only, requires resident selection and is
not ownership/jurisdiction/eligibility verification. County results do not
contain acreage or the portal's complete parcel address dropdown; missing
data stays unavailable. The capture's CMU address menu is not global data.

No document-upload step was observed, so no additional attachment workflow
is invented. The fence and right-of-way simulators remain separate.

## Routes and draft behavior

Use `/ez-mechanical` and `/ez-electrical`, or the four-way simulator
switcher. The main chooser is at `/`, the fence is at `/fence`, and the right-of-way guide at
`/right-of-way`. Each route has its own title and description.

Both new drafts start blank and save immediately in this browser only,
separately by trade and guest/account. They do not use or overwrite fence
or right-of-way draft keys. Storage failures are visible, downloads work
for incomplete drafts, and clearing requires confirmation. A scope or
structure-type change resets dependent self-performance declarations and
license-search status while keeping eligibility inputs.

The source did not capture a separate error for trying to advance without
a scope. The simulator adds a local navigation prompt to choose one before
opening Getting Started; this is not represented as an official City
validation rule.

## Typed guidance

`POST /api/intake/ez/{trade}/help` accepts `mechanical` or `electrical` and
the bounded existing guidance input. The server selects a dedicated policy
from the validated path parameter, never from untrusted client context.
This endpoint shares the intake concurrency/rate guard. It cannot write
drafts, verify licenses, perform payments or submit anything.

Regression checks cover the trade-specific policy, all six scope defaults,
untrusted context/history separation, input limits, and explicit provider
errors. These deterministic policy tests do not establish model safety.
