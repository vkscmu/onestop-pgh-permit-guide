# Captured fence application simulator

The `/fence` route reproduces the six observed stages of a Building &
Development fence application. The earlier right-of-way guide remains at
`/right-of-way`, with its separate saved draft, source guidance, and voice
interviewer. The root `/` now offers the main simulator chooser.

## Source and scope

Source: the user's **OneStopPGH Fence Application Replit Reference** PDF,
captured November 27, 2026, including its embedded field inventory and page
screenshots. This documents one observed residential/new-construction/fence
path, not official requirements for all construction projects.

- Exact labels/options and conditional accessory/fence fields come from the
  inventory. Screenshots establish the required marks for Scope of Work and
  Describe the Proposed Use.
- Only the captured CMU example parcel gets the captured Display Address
  list and observed acreage. It is labeled illustrative, not a real project
  or live county result.
- County search uses the existing read-only county service. It does not
  return net acres or the portal's parcel-wide address dropdown. Missing
  information is explicitly identified, not generated.
- Unknown branches/answer choices remain labeled unobserved. The simulator
  preserves dependent answers unless the resident explicitly resets them.
- The observed fee is $50 total/outstanding for that demo, **not a quote**.
  Both exact attestations are shown; PAY & SUBMIT is always disabled.
- The portal's observed summary-description dash is not reproduced: our
  summary shows the resident's actual description.

No screenshots, screenshot names, or real applicant identities were copied
into the public app. The supplied placeholder is not attached automatically
and is never represented as a valid site plan.

## Persistence and documents

Fence answers are browser-only, under a versioned key isolated by
guest/signed-in account. They do not use or overwrite the right-of-way
account-draft contract. Download and local save work for incomplete drafts.

Files use the existing authenticated private App Storage pipeline. The
document record retains `workflow`, hierarchical `category`, and `comments`.
Fence and right-of-way lists filter by workflow; the ten-file limit is shared
per account. Metadata edits are owner-protected and persisted by
`PATCH /api/documents/{id}`. Clearing form answers does not delete files.

On the captured fence path, Finish requires a **completed upload** typed as
Scaled Site Plan. Changing that file's type or deleting it closes the gate
again. This checks attachment presence only, never plan validity or approval.
Guests can explore and export incomplete answers but must sign in to upload.

The development schema was brought into line with the existing draft model
and new document metadata using additive columns only. The existing
`scripts/post-merge.sh` runs the schema push when merging; no production
schema was changed here.

## Guidance

`POST /api/intake/fence/help` uses a separate, capture-grounded text-guide
policy. It does not force right-of-way fields into a fence application.
Answers are advice only and cannot fill, submit, or pay for the draft.
The current hosted voice interviewer remains specific to right-of-way; it
is not presented as a fence interviewer.

## Checks

- `pnpm run typecheck`
- `pnpm test:intake` — includes field visibility, dependent-answer handling,
  separate storage keys, Finish gating, disabled payment, private metadata,
  bounded input and source-specific guide-policy checks.
- `pnpm --filter @workspace/api-server run test:documents` — file metadata
  bounds, hierarchy validation and file signatures.

The browser journey passed actual signed-in uploads, persisted metadata
edits, reload persistence, site-plan gating/deletion, draft download, and a
real text-guide response. Both attestations remained unable to enable PAY &
SUBMIT. The disposable test upload was deleted afterward.

The pass found a mobile grid-sizing issue and a stale gate notification;
these were corrected with explicit minimum-width constraints and a
notification reset when the attachment requirement is satisfied.
