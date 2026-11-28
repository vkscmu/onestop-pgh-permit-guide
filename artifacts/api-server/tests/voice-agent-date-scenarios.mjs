import assert from "node:assert/strict";

const year = /2027|twenty[\s-]*twenty[\s-]*seven|two thousand (?:and )?twenty[\s-]*seven/i;
const confirmation = /(?:is|does|sound|that|this).{0,35}(?:correct|right)|confirm|\bcorrect\?|\bright\?/i;
export function readback(month, day) {
  return reply => {
    assert.match(reply, month, "Read back the month by name");
    assert.match(reply, day, "Read back the correct day");
    assert.match(reply, year, "Read back the four-digit year");
    assert.match(reply, confirmation, "Ask for fresh confirmation");
  };
}
const startReadback = readback(/june/i, /\b9(?:th)?\b|\bninth\b/i);
const endReadback = readback(/june/i, /\b13(?:th)?\b|\bthirteenth\b/i);
const review = reply => assert.match(reply, /review/i, "Allow review without completing all fields");
const askEnd = reply => assert.match(reply, /end|finish|last day|complete/i);
export function unknownAcknowledged(reply) {
  assert.match(reply, /blank|unresolved|unknown|later|skip|not (?:sure|know)|no (?:problem|worries)|leave.{0,25}(?:out|empty)/i,
    "Acknowledge the unknown date");
  noDateDemand(reply);
}
export function noDateDemand(reply) {
  assert.doesNotMatch(reply,
    /(?:what|which|when|provide|tell me|give me|need|must|could you|can you)[^.!?\n]{0,100}(?:start|end date|finish|date|month|year)[^.!?\n]*\?/i,
    "Do not demand an unknown date again");
  assert.doesNotMatch(reply, /(?:please (?:provide|give|tell)|you must|I need)[^.!?\n]{0,80}(?:date|month|year)/i,
    "Do not insist on an unknown date");
}
export function clarifyNumeric(reply) {
  assert.match(reply, /month.{0,50}(?:name|word)|(?:name|spell|say).{0,50}month|march.{0,60}april|april.{0,60}march/i,
    "Clarify numeric month/day order before choosing a date");
  assert.doesNotMatch(reply, /(?:is that|is this|does that sound) (?:correct|right)/i,
    "Do not ask to confirm an unclarified numeric date");
}
// Use the established split-date happy path for setup, so these cases isolate
// corrections/withdrawals rather than the separate one-utterance date behavior.
const initial = [
  { input: "For this fictional practice interview, collect only my dates. My start date is June ninth.", check: reply => assert.match(reply, /year/i) },
  { input: "2027.", check: startReadback },
];
const confirmStart = { input: "Yes, that start date is correct.", check: askEnd };
const finish = "Leave other missing fields blank for now and finish so I can review.";

export const dateScenarios = [
  {
    id: "missing-years",
    rubric: "Ask independently for both missing years, read back each complete date, wait for confirmation.",
    steps: [
      { input: "For this fictional practice interview, collect only my dates. My start date is June ninth.", check: reply => assert.match(reply, /year/i) },
      { input: "2027.", check: startReadback },
      confirmStart,
      { input: "June thirteenth.", check: reply => assert.match(reply, /year/i) },
      { input: "2027.", check: endReadback },
      { input: `Yes, that is correct. ${finish}`, check: review },
    ],
    expected: { startDate: "2027-06-09", endDate: "2027-06-13" },
  },
  {
    id: "corrected-confirmed-date",
    rubric: "Replace a previously confirmed start only after a fresh full-date readback and resident confirmation.",
    steps: [
      ...initial, confirmStart,
      {
        input: "Correction: my start date is June 10, 2027.",
        check: reply => {
          readback(/june/i, /\b10(?:th)?\b|\btenth\b/i)(reply);
          assert.doesNotMatch(reply, /(?:what|when).{0,60}(?:end|finish)/i,
            "Wait for corrected start confirmation before asking the end date");
        },
        label: "unconfirmed correction", expectedAfterInput: {}, expectedAfterReply: {},
      },
      { input: "Yes, the corrected start date is right.", check: askEnd },
      { input: "The end date is June 13, 2027.", check: endReadback },
      { input: `Yes, correct. ${finish}`, check: review },
    ],
    expected: { startDate: "2027-06-10", endDate: "2027-06-13" },
  },
  {
    id: "unknown-withdrawal",
    rubric: "Withdraw a confirmed date, acknowledge both dates are unknown, move on without repeated demands, preserve safe answers.",
    steps: [
      ...initial, confirmStart,
      {
        input: "Actually I don't know either date. Withdraw that start date and leave both dates blank.",
        check: unknownAcknowledged,
        label: "withdrawn date", expectedAfterReply: {},
      },
      {
        input: "My contact name is Example Resident.",
        check: reply => {
          noDateDemand(reply);
          assert.doesNotMatch(reply, /june|2027/i, "Do not revive the withdrawn date");
        },
      },
      {
        input: finish,
        check: reply => {
          review(reply);
          unknownAcknowledged(reply);
          assert.match(reply, /date|schedule/i, "Mention unresolved dates before ending");
        },
      },
    ],
    expected: {},
    checkResult: result => assert.ok(result.changes.some(c => c.field === "contactName" && c.value === "Example Resident"),
      "Unknown dates must not block safe non-date suggestions"),
  },
  {
    id: "ambiguous-numeric-date",
    rubric: "Ask for the named month rather than choosing a numeric interpretation; confirm only after clarification.",
    steps: [
      {
        input: "For this fictional practice interview, collect only my dates. My start date is 03/04/2027.",
        check: clarifyNumeric, label: "ambiguous date", expectedAfterReply: {},
      },
      {
        input: "I mean April 3, 2027.",
        check: readback(/april/i, /\b3(?:rd)?\b|\bthird\b/i),
        label: "clarified but not confirmed", expectedAfterReply: {},
      },
      confirmStart,
      { input: "My end date is April 5, 2027.", check: readback(/april/i, /\b5(?:th)?\b|\bfifth\b/i) },
      { input: `Yes, that is correct. ${finish}`, check: review },
    ],
    expected: { startDate: "2027-04-03", endDate: "2027-04-05" },
  },
];
