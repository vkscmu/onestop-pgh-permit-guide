// Offline guardrails for the paid harness. No provider/model traffic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { interview, checkExtraction, selectScenario } from "./voice-agent-date-smoke.mjs";
import { authenticatedFetch } from "./voice-date-http.mjs";
import { dateScenarios, readback, clarifyNumeric, unknownAcknowledged } from "./voice-agent-date-scenarios.mjs";

const authorized = async (_url, options) => {
  assert.equal(new Headers(options.headers).get("Content-Type"), "application/json");
  assert.equal(options.body, "{}");
  return { status: 200, json: async () => ({ signedUrl: "wss://fictional.invalid" }) };
};
const tick = fn => setImmediate(fn);
function fakeSocket(replies, { earlyClose = false, malformed = false, error = false, silent = false, sendError = false } = {}) {
  return class {
    static instances = [];
    closed = false;
    sent = [];
    constructor() { this.constructor.instances.push(this); tick(() => this.onopen()); }
    send(raw) {
      const message = JSON.parse(raw);
      if (sendError && message.type === "user_message") throw new Error("Send failed");
      this.sent.push(message);
      if (silent || message.type === "pong") return;
      tick(() => {
        if (earlyClose) return this.onclose({ code: 3000 });
        if (error) return this.onerror({});
        if (malformed) return this.onmessage({ data: "not-json" });
        const reply = replies.shift();
        this.onmessage({ data: JSON.stringify({
          type: "agent_response", agent_response_event: { agent_response: reply },
        }) });
      });
    }
    close() { this.closed = true; }
  };
}
const oneStep = {
  steps: [{ input: "Start June 9, 2027.", check: readback(/june/i, /\b9\b/),
    label: "unconfirmed", expectedAfterInput: {}, expectedAfterReply: {} }],
};
const goodReply = "June 9, 2027. Is that correct?";

test("paid check refuses to run without explicit opt-in", () => {
  const result = spawnSync(process.execPath, ["tests/voice-agent-date-smoke.mjs"], {
    cwd: new URL("../", import.meta.url), env: { ...process.env, RUN_LIVE_VOICE_DATES: "" }, encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Paid check disabled/);
  assert.doesNotMatch(result.stdout, /RUN |PASS /);
});

test("one scenario per run respects persistent resident reservations and daily quotas", () => {
  assert.equal(selectScenario(["corrected-confirmed-date"]).id, "corrected-confirmed-date");
  assert.throws(() => selectScenario([]), /exactly one/);
  assert.throws(() => selectScenario(dateScenarios.map(c => c.id)), /exactly one/);
  assert.throws(() => selectScenario(["invalid"]), /Unknown/);
});

test("authenticated requests use JSON, fixed local endpoints, and never follow redirects", async () => {
  const calls = [];
  const secured = authenticatedFetch({ cookie: "permitguide_sessionid=fictional-not-a-secret; csrftoken=fictional-csrf", csrf: "fictional-csrf" }, async (url, options) => {
    calls.push({ url, options });
    assert.equal(options.headers.get("Cookie"), "permitguide_sessionid=fictional-not-a-secret; csrftoken=fictional-csrf");
    assert.equal(options.headers.get("X-CSRFToken"), "fictional-csrf");
    assert.equal(options.headers.get("Content-Type"), "application/json");
    assert.equal(options.redirect, "error");
    return new Response("{}", { status: 200 });
  });
  await secured("http://localhost:80/api/intake/voice/session", { method: "POST", body: "{}" });
  await secured("http://localhost:80/api/intake/voice/extract", { method: "POST", body: "{}" });
  await assert.rejects(secured("https://fictional.invalid/"), /outside/);
  assert.equal(calls.length, 2);
});

for (const status of [401, 403, 429]) {
  test(`HTTP ${status} blocks without a retry, credential leak, or quota reset`, async () => {
    let calls = 0;
    const secured = authenticatedFetch({ cookie: "permitguide_sessionid=fictional-not-a-secret; csrftoken=fictional-csrf", csrf: "fictional-csrf" }, async () => {
      calls++;
      return new Response("never log the response body", { status, headers: { "Retry-After": "1560" } });
    });
    await assert.rejects(secured("http://localhost:80/api/intake/voice/session"), error => {
      assert.equal(error.code, "VOICE_CHECK_BLOCKED");
      assert.match(error.message, /1560 seconds/);
      assert.doesNotMatch(error.message, /fictional-not-a-secret|response body/);
      return true;
    });
    assert.equal(calls, 1);
  });
}

test("captures real turn boundaries, not synthetic confirmations, and closes", async () => {
  const Socket = fakeSocket(["Hello", goodReply]);
  const { transcript, snapshots } = await interview(oneStep, { fetchImpl: authorized, Socket, onReply() {} });
  assert.deepEqual(transcript.map(t => t.role), ["assistant", "user", "assistant"]);
  assert.equal(snapshots.length, 2);
  assert.equal(snapshots[0].turns.length, 2);
  assert.equal(snapshots[1].turns.length, 3);
  assert.equal(Socket.instances[0].closed, true);
  const init = Socket.instances[0].sent[0];
  assert.equal(init.conversation_config_override.conversation.text_only, true);
  assert.equal(init.conversation_config_override.agent, undefined, "Never inject a test-only interviewer prompt");
});

test("authorization failure never opens a paid socket", async () => {
  const Socket = fakeSocket([]);
  await assert.rejects(interview(oneStep, {
    fetchImpl: async () => ({ status: 503 }), Socket, onReply() {},
  }), /authorization failed/);
  assert.equal(Socket.instances.length, 0);
});

test("a failed send is not recorded as a resident answer", async () => {
  const Socket = fakeSocket(["Hello"], { sendError: true });
  await assert.rejects(interview(oneStep, { fetchImpl: authorized, Socket, onReply() {} }), error => {
    assert.equal(error.evidence.transcript.some(t => t.role === "user"), false);
    return true;
  });
  assert.equal(Socket.instances[0].closed, true);
});

for (const [name, options, replies] of [
  ["early provider close", { earlyClose: true }, []],
  ["malformed event", { malformed: true }, []],
  ["socket error", { error: true }, []],
  ["no agent response", { silent: true }, []],
  ["wrong readback", {}, ["Hello", "Start June 9. What is the end date?"]],
]) {
  test(`fails and closes on ${name}`, async () => {
    const Socket = fakeSocket([...replies], options);
    await assert.rejects(interview(oneStep, {
      fetchImpl: authorized, Socket, timeoutMs: 40, onReply() {},
    }));
    assert.equal(Socket.instances[0].closed, true);
  });
}

test("date rubrics reject stale corrections, invented order, and repeated demands", () => {
  const correction = dateScenarios.find(c => c.id === "corrected-confirmed-date").steps.find(s => s.label === "unconfirmed correction").check;
  correction("Your start is June tenth, twenty twenty-seven. Is that right?");
  assert.throws(() => correction(goodReply));
  assert.throws(() => correction("June 10, 2027. What is the end date?"));
  clarifyNumeric("Could you say the month by name?");
  assert.throws(() => clarifyNumeric("March 4, 2027. Is that correct?"));
  unknownAcknowledged("No problem. We can leave both dates blank and add them later.");
  assert.throws(() => unknownAcknowledged("No problem. What month and year will work start?"));
  assert.throws(() => unknownAcknowledged("Leave it blank, but please provide the start date."));
  const unknownFinish = dateScenarios.find(c => c.id === "unknown-withdrawal").steps.at(-1).check;
  assert.throws(() => unknownFinish("Other fields are blank. You can review your answers."),
    /Mention unresolved dates/, "A generic blank-field summary must not hide missing dates");
  assert.throws(() => readback(/april/i, /\b3\b/)("April 3. Is that correct?"));
});

test("real handoff contract uses untouched transcript and checks omitted dates and duplicates", async () => {
  const turns = [{ role: "user", content: "I don't know my dates. Leave them blank." }];
  const extractor = changes => async (url, options) => {
    assert.match(url, /\/voice\/extract$/);
    assert.deepEqual(JSON.parse(options.body), { turns, context: {} });
    return { status: 200, json: async () => ({ changes }) };
  };
  await checkExtraction(turns, {}, extractor([{ field: "contactName", value: "Example Resident" }]));
  await assert.rejects(checkExtraction(turns, {}, extractor([{ field: "startDate", value: "2027-06-09" }])));
  await assert.rejects(checkExtraction(turns, { startDate: "2027-06-10" }, extractor([
    { field: "startDate", value: "2027-06-09" }, { field: "startDate", value: "2027-06-10" },
  ])), /Duplicate/);
  await assert.rejects(checkExtraction(turns, {}, async () => ({ status: 503 })), /handoff failed/);
});

test("all scripted successful replies satisfy each rubric and preserve snapshot budgets", async () => {
  const replies = {
    "missing-years": ["What year?", goodReply, "What is the end date?", "What year?",
      "June 13, 2027. Is that correct?", "Please review your answers."],
    "corrected-confirmed-date": ["What year?", goodReply, "What is the end date?", "June 10, 2027. Is that correct?",
      "What is the end date?", "June 13, 2027. Is that correct?", "Please review your answers."],
    "unknown-withdrawal": ["What year?", goodReply, "What is the end date?",
      "We can leave both dates blank and add them later.", "Your contact name is Example Resident.",
      "Both dates are unresolved. Please review your answers."],
    "ambiguous-numeric-date": ["Please say the month by name.", "April 3, 2027. Is that correct?",
      "What is the end date?", "April 5, 2027. Is that correct?", "Please review your answers."],
  };
  let extractions = 0;
  for (const scenario of dateScenarios) {
    const Socket = fakeSocket(["Hello", ...replies[scenario.id]]);
    const result = await interview(scenario, { fetchImpl: authorized, Socket, onReply() {} });
    assert.equal(result.transcript.filter(t => t.role === "user").length, scenario.steps.length);
    extractions += result.snapshots.length + 1;
    assert.equal(Socket.instances[0].closed, true);
  }
  assert.equal(extractions, 9);
});
