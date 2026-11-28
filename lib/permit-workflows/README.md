# Captured workflow definitions

Six source-grounded practice workflows supplement the existing Building & Development,
ROW and EZ trade simulators. Do not change existing workflow identifiers.

`source-inventories.json` is generated from the seven-workflow PDF's embedded JSON
with `scripts/extract-workflow-reference.py`. It deliberately excludes captured values,
identities, parcel/address menus, draft numbers, fee values and historical meeting slots.
The older Building & Development inventory uses a separate schema and remains covered
by the existing generic simulator; it is not a seventh new workflow.

For capture evidence, see the supplied PDF sections and screenshot appendices:
Occupancy 2–41, Pre-Application 42–105, Entire Demolition 106–127, Interior Demolition
128–155, Building & Development 156–206, Electrical 207–232, Mechanical 233–258.

`index.ts` supplies the editable controls, conditional visibility, document classifications
and per-workflow limitations. The reference UI may use different simplified ordering,
but `portalSteps` always preserves the observed source order. Required markers are
captured UI indicators, not official legal determinations.

Standard Electrical includes its own observed SPID field. It does not inherit the EZ
license gate; the existence of a standard review does not unlock the uncaptured EZ review.
Interior demolition stops at License Selection. Pre-application dates cannot be booked.
Fee snapshots belong to the source scenario, not the resident's answers or an estimate.
