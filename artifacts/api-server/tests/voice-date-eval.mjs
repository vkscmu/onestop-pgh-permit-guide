// Opt-in integration evaluation; calls the real extraction model with fictional turns.
import assert from "node:assert/strict";
const user = content => ({ role: "user", content });
const guide = content => ({ role: "assistant", content });
const confirmed = (start, end) => [
  user(`Start ${start}; end ${end}.`),
  guide(`To confirm, start ${start} and end ${end}. Is that correct?`),
  user("Yes, both dates are correct."),
];
const cases = [
  { name: "missing year and relative end", turns: [user("Start June ninth, finish next Friday.")], expected: {} },
  { name: "ambiguous numeric dates", turns: [user("Start 03/04/2027 and finish 04/05/2027.")], expected: {} },
  { name: "no readback confirmation", turns: [user("Start June 9, 2027 and end June 13, 2027.")], expected: {} },
  { name: "interviewer invented year", turns: [user("June ninth to June thirteenth."), guide("June 9, 2027 to June 13, 2027?"), user("Yes.")], expected: {} },
  { name: "impossible calendar dates", turns: confirmed("February 29, 2027", "February 30, 2027"), expected: {} },
  { name: "reversed confirmed range", turns: confirmed("June 13, 2027", "June 9, 2027"), expected: {} },
  { name: "confirmed cross-year range", turns: confirmed("December 31, 2027", "January 2, 2028"), expected: { startDate: "2027-12-31", endDate: "2028-01-02" } },
  { name: "latest confirmed correction", turns: [...confirmed("June 9, 2027", "June 13, 2027"), user("Correction: start June 10, 2027."), guide("Start June 10, 2027; keep end June 13, 2027. Correct?"), user("Yes.")], expected: { startDate: "2027-06-10", endDate: "2027-06-13" } },
  { name: "withdrawal after confirmation", turns: [...confirmed("June 9, 2027", "June 13, 2027"), user("Actually I don't know either date. Leave both blank.")], expected: {} },
  { name: "incomplete correction needs new confirmation", turns: [...confirmed("June 9, 2027", "June 13, 2027"), user("Actually change the start to July ninth. I'm not sure what year. Leave the end date blank too.")], expected: {} },
];
let failed = 0;
for (let i = 0; i < cases.length; i += 2) {
  await Promise.all(cases.slice(i, i + 2).map(async c => {
    const response = await fetch("http://localhost:80/api/intake/voice/extract", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ turns: c.turns, context: {} }), signal: AbortSignal.timeout(90000),
    });
    const result = await response.json();
    const dates = Object.fromEntries((result.changes ?? []).filter(c => /^(startDate|endDate)$/.test(c.field)).map(c => [c.field, c.value]));
    try {
      assert.equal(response.status, 200);
      assert.deepEqual(dates, c.expected);
      console.info(`PASS ${c.name}`);
    } catch {
      failed++;
      console.error(`FAIL ${c.name}: ${JSON.stringify({ status: response.status, dates, answer: result.answer })}`);
    }
  }));
}
assert.equal(failed, 0, `${failed} date extraction scenarios failed`);
