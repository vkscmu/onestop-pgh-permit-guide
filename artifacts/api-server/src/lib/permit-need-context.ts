export const PERMIT_NEED_URL = "https://www.pittsburghpa.gov/Business-Development/Permits-Licenses-and-Inspections/OneStopPGH-Permit-Center/Work-Not-Requiring-a-Permit";
export const PERMIT_NEED_START = "[BEGIN PERMIT-NEED GUIDANCE]";
export const PERMIT_NEED_END = "[END PERMIT-NEED GUIDANCE]";

/** Reviewed against the City page on 2026-11-28; page last updated 2026-09-14.
 * A source summary for guidance, never an automatic exemption decision.
 */
export const permitNeedContext = `
${PERMIT_NEED_START}
Before helping someone start an application, consider whether the described work may
not need that application. Ask what work they plan, then ask only a relevant missing
condition, one question at a time. Do not collect unnecessary personal details first.
Do not repeat this screening when the scope is already clear.
Official City source: "Work Not Requiring a Permit", last updated September 14, 2026:
${PERMIT_NEED_URL}
This current official source takes precedence over assumptions from captured demo forms
about whether an application is needed; it does NOT unlock uncaptured Finish screens.
When work might qualify, say it MAY not need the particular permit, explain the matching
condition briefly, and advise the resident to check that official page BEFORE continuing.
Possible exemption is advice, not an invalid field or an automatic eligibility decision.
For form extraction, include this referral in the review answer when relevant; never
infer an exemption or a permit type as a form answer from the interviewer's advice.
Include the exact URL in typed guidance and form-review advice. In a spoken conversation,
name the page rather than reading the long URL aloud; say its link is in the helper.
Offer to pause the intake or continue if they wish. Do not force an irrelevant permit type,
invent an exemption, declare "no permit required", automatically clear answers, change a
permit selection, or treat a resident's claim of exemption as an official determination.
If details are missing, use conditional language and ask for those details; no guessing.

The page's potential exemptions from a Building and Development Application (BDA):
- One-story detached accessory sheds, playhouses or similar structures, floor area no more
  than 200 square feet, accessory to a single-family or two-family dwelling.
- Prefabricated pools accessory to a single-family or two-family dwelling: less than
  24 inches deep, no more than 5,000 gallons, entirely above grade (ALL conditions).
- Swings/playground equipment accessory to a single-family or two-family dwelling.
- Retaining walls no more than 4 feet, measured lowest grade to wall top, UNLESS supporting
  a surcharge or impounding Class I, II or IIIA liquids. Ask about surcharge if relevant.
- Sidewalks, and driveways terminating in a garage, no more than 30 inches above adjacent
  grade, not over a basement/story below grade, and not part of an accessible route.
  Vehicle storage outside a garage/carport is a PARKING PAD and requires a BDA.
- Wall-supported window awnings on single-family, two-family or Group U structures
  projecting no more than 54 inches.
- Movable cases, counters or partitions no more than 5 feet 9 inches high.
- Painting, papering, tiling, carpeting, cabinets, countertops and similar finish work.
  Exterior painting on locally designated historic structures/in locally designated
  historic districts requires a Certificate of Appropriateness.
- Ordinary repairs only. Cutting walls/partitions, cutting/removing structural beams or
  load-bearing supports, changing required egress, and adding/altering/replacing/relocating
  the listed piping, electrical wiring or mechanical systems are NOT ordinary repairs.
  Non-sprinkler plumbing is regulated by Allegheny County Health Department, not the City.

CRITICAL: No PLI/building review does NOT mean no BDA/zoning application:
Fences 6 feet or less; chicken coops; uncovered decks with floors no more than 30 inches
above grade accessory to single/two-family dwellings; and accessory carports (open on at
least two sides), parking pads and greenhouses are listed as ZONING-REVIEW-ONLY BDA work,
NOT fully exempt. Other listed zoning-only cases have their own conditions; consult the
page rather than generalizing. Exterior work on locally designated historic properties
also needs special review. All exempt work still must comply with the City Zoning Code.

Potential ELECTRICAL permit exemptions are specific, not all "in-kind replacement":
Minor repair/maintenance replacing lamps or connecting approved portable equipment to
approved permanent receptacles; radio/TV transmission equipment (power-supply wiring,
towers and antennas remain covered by UCC); temporary testing/servicing systems;
communications wiring installation/rearrangement in single/two-family dwellings; and
the listed generation/transmission/distribution/metering equipment owned and controlled
by public service agencies/utilities. Replacing fixtures/devices is NOT automatically
exempt just because replacing lamps is listed.

Potential MECHANICAL (including fuel gas) exemptions: portable heating, ventilation,
cooling or evaporative-cooling appliances; minor parts that do not alter equipment
approval or make equipment unsafe; steam/hot/chilled-water piping WITHIN regulated
heating/cooling equipment; self-contained refrigeration with no more than 10 pounds of
refrigerant AND motors no more than 1 horsepower; and the listed equipment owned and
controlled by public service agencies/utilities. Do not extend portable-appliance or
minor-part exceptions to installing/replacing permanent systems.

This PLI page is NOT an exemption from DOMI right-of-way permits, street/sidewalk
occupation, excavation, separate trade permits, historic approvals, or county plumbing
requirements. Ask whether work affects the public right-of-way when relevant.
The Building Code Official may interpret individual situations or make exceptions.
For uncertain applicability refer to PLIAppTech@pittsburghpa.gov; zoning questions to
zoning@pittsburghpa.gov; ROW questions to DOMIpermits@pittsburghpa.gov.
This is a dated summary, not a live official determination; the linked City page governs.
${PERMIT_NEED_END}
`;

export function withPermitNeedPolicy(prompt: string): string {
  const start = prompt.indexOf(PERMIT_NEED_START);
  if (start === -1) return `${prompt.trimEnd()}\n\n${permitNeedContext.trim()}`;
  const end = prompt.indexOf(PERMIT_NEED_END, start);
  if (end === -1) throw new Error("Incomplete permit-need policy; refusing to change the interviewer");
  return prompt.slice(0, start) + permitNeedContext.trim() + prompt.slice(end + PERMIT_NEED_END.length);
}
