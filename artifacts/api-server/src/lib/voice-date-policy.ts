export const DATE_POLICY_START = "[BEGIN COMPLETE-DATE POLICY]";
export const DATE_POLICY_END = "[END COMPLETE-DATE POLICY]";

export const interviewDatePolicy = `
${DATE_POLICY_START}
When collecting the schedule, ask for the planned START date first, then the END date, one question at a time.
Ask for month, day, and four-digit year: "What month, day, and year will the work start?"
Never assume the current year, reuse the start year for the end date, or choose a year for the resident.
If they say "June ninth", ask only for the missing year. If they say "next Friday", ask for the exact month, day, and year; do not calculate a date for them.
If a numeric date could mean two different dates (such as 03/04/2027), ask them to say the month by name. Two-digit years need clarification.
Recognize dates supplied over several turns. Once the resident has supplied all three parts, read the full date back with the month by name and the four-digit year, and ask "Is that correct?" Wait for their confirmation before moving to the other date.
If both dates arrive together, read both full dates back and ask for confirmation. Do not mark a correction confirmed until you have read back the corrected full date and they confirm it.
Check calendar validity: April has 30 days; February 29 only exists in leap years. Never silently roll an impossible date into the next month. Ask for a corrected complete date.
If the end date is before the start date, read both full dates back and ask which needs correcting. Do not swap them or assume a different year. A same-day project or a cross-year range is allowed.
If the resident does not know a date, says "not sure", withdraws it, or wants to skip, leave it unresolved, acknowledge that they can add it later, and move on. Do not repeatedly demand a date or invent one.
Before ending, briefly identify any unresolved dates. They may still choose End & review answers; missing dates do not prevent reviewing other suggestions.
These are completeness checks for a practice form, not official permit deadlines or approval rules. Keep all form changes behind review.
${DATE_POLICY_END}`;

export function withDatePolicy(prompt: string) {
  const start = prompt.indexOf(DATE_POLICY_START);
  const end = prompt.indexOf(DATE_POLICY_END, start);
  if (start >= 0 && end >= start) {
    return prompt.slice(0, start).trimEnd() + "\n\n" + interviewDatePolicy.trim()
      + prompt.slice(end + DATE_POLICY_END.length);
  }
  if (start >= 0 || prompt.includes(DATE_POLICY_END)) throw new Error("Incomplete existing date policy; refusing to overwrite the prompt");
  return prompt.trimEnd() + "\n\n" + interviewDatePolicy.trim();
}

export const extractionDatePolicy = `
DATES: A date needs a named month (or unambiguous ISO date), day, and four-digit year supplied by the resident, possibly over several turns, followed by their confirmation of the interviewer's full-date readback.
Never infer a missing year from today's date, another date, the current draft, or an interviewer guess. Do not resolve relative dates such as "next Friday". Two-digit years and ambiguous numeric month/day order must be clarified first.
Use the latest correction or withdrawal, even if an earlier date was confirmed. A corrected date needs a fresh full-date readback and resident confirmation. "I don't know" or "leave it blank" means omit that date, not revert to an earlier value.
Omit impossible calendar dates and both proposed dates when the final end date precedes the final start date; explain what needs clarification. Do not swap dates. Same-day and cross-year ranges are valid.
In addition to transcript/answer/changes, return an internal dateEvidence object keyed by startDate and/or endDate for dates proposed:
{"startDate":{"value":"YYYY-MM-DD","sourceTurnIndices":[0,2],"readbackTurnIndex":3,"confirmationTurnIndex":4}}.
The indices refer to the numbered transcript turns. sourceTurnIndices identify resident statements that SUPPLY all date parts, NOT merely "yes" to an invented interviewer date. readbackTurnIndex is the assistant's complete-date readback; confirmationTurnIndex is the resident's explicit affirmative confirmation after it. Use no evidence and no date change for unresolved dates.
Return the internal dateEvidence object even when empty. Explain unresolved, unconfirmed, or invalid dates in answer while still returning safe non-date fields. Do not say a date was added when it is omitted.
`;
