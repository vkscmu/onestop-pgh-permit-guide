# Simulator selection and reference handoff

The main page `/` selects between `/fence`, `/right-of-way`,
`/ez-mechanical` and `/ez-electrical`. Moving the fence route does not
change its browser-storage keys or erase saved answers.

Every simulator offers **Download PDF** and **Download JSON** at its
handoff:

- Fence: Finish, or Documents when the missing-site-plan gate blocks
  Finish. A compact panel is also available beside the draft.
- Right-of-way: Review (including incomplete drafts) and the completion
  receipt.
- Both EZ trades: License Selection, the last captured step. The practice
  handoff is separate from the still-blocked City Finish step.

The two formats use a shared snapshot. Its timestamp stays paired between
downloads until the answers or attachment metadata change.
For signed-in right-of-way projects, the selected project name appears in
the download panel, PDF heading/title, JSON `projectName`, and bounded safe
filenames. A name-derived suffix distinguishes names that sanitize alike;
no account or draft IDs are added. Switching or renaming projects updates
the snapshot, including its selected-project-only attachment inventory.
Unnamed guest and other simulator exports keep their existing filenames.

## PDF reference

The PDF contains labeled fields, current applicable answers, explicit
blanks/unchecked declarations, completeness notes, recorded-default
provenance, and a supporting-file inventory. Long answers continue across
pages; section labels and page footers remain readable. The PDF is
selectable text, not a screenshot.

An embedded DejaVu Sans subset supports accented names and many Unicode
scripts. Unsupported characters are explicitly escaped as `[U+hex]` and
explained in the PDF; the JSON always retains the exact original text.
The font and its license are supplied by a package, not a remote font
service.

## JSON reference

The versioned `onestoppgh-practice-reference` format includes sections with
stable field keys, official/captured labels, values and provenance. It is
**this app's reference format**, not a City-approved import contract.
Residents may attach either file only where the official portal accepts
the file type. Neither download submits an application or pays a fee.

Inactive hidden conditional answers are omitted. File metadata is
explicitly selected: name, type, size, comments and unverified status.
Uploaded file bytes, database IDs, account IDs, private paths and signed
URLs are not exported. Supporting documents must be attached separately
where required. Source demo fees are not presented as project fee quotes.

Files are generated in the browser; creating them does not write resident
answers to a new server export service. Residents are warned that their
downloads may contain personal information.

## Verification

Tests cover navigation, canonical field mapping and active branches,
private-metadata exclusion, incomplete handoffs, paired downloads,
generation errors and actual PDF bytes/page counts for all four types.
Fictional PDF/JSON fixtures are generated under the ignored
`generated-artifacts/reference-check/` directory. The optional
`.agents/scripts/check-reference-pdfs.py` uses PyMuPDF to confirm every
field label/value was preserved and all text stays within page bounds.
