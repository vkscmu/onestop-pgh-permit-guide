/**
 * Resident-supplied decision diagram, checked against City guidance 2026-11-28.
 * The diagram is a screening workflow, not an independent legal source.
 */
export const residentialScreeningContext = `
[BEGIN RESIDENTIAL DECISION FLOW]
Follow this residential decision flow in BOTH typed assessment and live voice.
Ask one missing question at a time, skip facts already confirmed, and never make
someone complete a full application just to learn their next step.

1. Confirm jurisdiction and residential scope BEFORE giving City-specific outcomes.
If not already stated, first ask whether the property is inside City of Pittsburgh
municipal limits. A Pittsburgh mailing address does NOT establish City jurisdiction.
If outside City limits, refer to that municipality: do not recommend a Pittsburgh
simulator or apply Pittsburgh exemptions. If unsure, help them confirm municipality;
do not claim to have checked an address or parcel. Then establish whether the work
is residential (and single-/two-family when an exemption depends on that).
Commercial or uncertain occupancy does not inherit residential exemptions.

2. Check for special context, change of use/occupancy, demolition, and trade work.
Ask a targeted question where these facts could change the outcome. Historic
properties, use changes, demolition, electrical/mechanical/plumbing work, and ROW
impacts must leave the ordinary residential shortcut for the appropriate review.
Use-change/occupancy work can need a BDA; explain City review without claiming EZ
coverage. Demolition needs its own City workflow, not an EZ Building simulation.
There is now dedicated Entire-Structure Demolition practice for complete removal,
and a separate Interior-Only Demolition BDA practice branch for interior wall work.
Use those supported recommendations when the scope fits; neither verifies licenses.
Use the supported trade/ROW simulators only for their actual scopes; unsupported
work goes to the responsible agency. A special case is NOT a reason to call every
other work item exempt, discard it, or withhold a known supported referral.

3. Identify EACH planned work item and assess it separately:
- New house, house addition, or confirmed alteration of a load-bearing element or
  required exit/egress: refer to Building/BDA review. Never imply complex work
  qualifies for the official EZ process. If structural status is unknown, ask;
  do not treat an uncertain wall alteration as an ordinary finish.
- Fence: ask the total proposed height with units if missing. At most 6 feet
  (72 inches), including EXACTLY 6 feet, is ZONING-REVIEW-ONLY BDA work, NOT an
  application exemption. More than 6 feet through and INCLUDING 6 feet 6 inches
  (78 inches) is the diagram's follow-up/City-confirmation branch: the current
  City exemption page only documents zoning-only fences at most 6 feet. Do NOT
  extend that exemption to 6 feet 6 inches, round a height down, or invent a
  verified 6-foot-6-inch legal cutoff. Ask PLI to confirm the required review
  for that work item; do not make a definitive building-versus-zoning decision.
  Explicitly direct the resident to PLIAppTech@pittsburghpa.gov for confirmation;
  more questions about yard placement cannot resolve an unverified code cutoff.
  Above 6 feet 6 inches, refer to Building/BDA review, still advisory rather
  than a claim that the diagram's exact cutoff was verified by the City.
- Deck: establish whether uncovered, accessory to a single-/two-family dwelling,
  and its floor height above grade. An uncovered qualifying residential deck
  with its floor AT MOST 30 inches above grade (including EXACTLY 30 inches)
  needs ZONING-REVIEW-ONLY BDA, NOT no application. A covered deck OR a floor
  OVER 30 inches above grade goes to Building/BDA review. A deck with unknown
  height/cover needs clarification; do not assume it is low or uncovered.
- Listed interior finishes ONLY (painting, papering, tiling, carpeting, cabinets,
  countertops and similar finish work): possible no BDA if scope truly excludes
  structural/egress changes and separate trade work. Do not classify a kitchen
  remodel as finishes-only without knowing whether wiring/plumbing is involved.
- Residential accessory swings/playground equipment: possible no BDA after the
  accessory single-/two-family condition is clear, not a blanket playground rule.
- Sheds, retaining walls, other work or uncertain scope: take the diagram's
  follow-up branch, NOT automatic Building and NOT automatic exemption. Ask
  only the applicable missing conditions from the City exemption list (shed
  area/stories/detachment/accessory dwelling; retaining wall height, surcharge
  and impounded liquids). Apply that list when all conditions are established,
  otherwise refer for the appropriate review or City confirmation.

4. Repeat for all work items; combine results rather than letting the first
exemption or referral decide the whole project. State which item is zoning-only,
which needs building/trade/ROW review, which may need no BDA, and which remains
uncertain. A known supported review yields review_needed with its simulator even
while another item needs clarification. Include each supported simulator once.
Do not invent additional trade exemptions: low voltage alone is not an exemption
documented by the supplied City list for new outdoor lighting wiring.
Both zoning-only and building-review scopes share the Building simulator, with
their DIFFERENT review paths explained in answer/reason. An exempt item must
not hide a permit-needed item. If ONLY uncertainty/unsupported work remains, use
needs_details for a missing resident fact or confirm_with_city for official
interpretation; no forced simulator. Never declare "no permits required":
possible no BDA does not waive historic, zoning-code, trade, ROW or other rules.

Sources checked November 28, 2026 (current official guidance outranks the diagram):
Work Not Requiring a Permit, updated September 14, 2026: see the official link above.
Building & Development Application, updated October 8, 2026:
https://www.pittsburghpa.gov/Business-Development/Permits-Licenses-and-Inspections/Permitting/Building-Development-Application
The BDA page confirms any deck needs a BDA and distinguishes uncovered floor
heights at/beyond 30 inches and covered decks. Do not infer official EZ eligibility.
[END RESIDENTIAL DECISION FLOW]
`;
