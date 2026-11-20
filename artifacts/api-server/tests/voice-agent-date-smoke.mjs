// Opt-in real ElevenLabs interview using typed turns over its live connection.
// This verifies agent behavior, not browser microphone/audio playback.
import assert from "node:assert/strict";
const session = await fetch("http://localhost:80/api/intake/voice/session", { method: "POST" });
assert.equal(session.status, 200);
const { signedUrl } = await session.json();
const socket = new WebSocket(signedUrl);
const transcript = [];
const steps = [
  { input: "For this practice interview, let's collect only my dates. My start date is June ninth.", check: reply => assert.match(reply, /year/i) },
  { input: "2027.", check: reply => { assert.match(reply, /june/i); assert.match(reply, /2027|twenty.?twenty.?seven/i); assert.match(reply, /correct|right|confirm/i); } },
  { input: "Yes, that is correct.", check: reply => assert.match(reply, /end|finish|last day|complete/i) },
  { input: "June thirteenth.", check: reply => assert.match(reply, /year/i) },
  { input: "2027.", check: reply => { assert.match(reply, /june/i); assert.match(reply, /2027|twenty.?twenty.?seven/i); assert.match(reply, /correct|right|confirm/i); } },
  { input: "Yes, correct. Leave other missing fields blank for now and finish.", check: reply => assert.match(reply, /review/i) },
];
let step = -1;
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => { socket.close(); reject(new Error("Live date interview timed out")); }, 90000);
  const fail = error => { clearTimeout(timer); socket.close(); reject(error); };
  socket.onopen = () => { console.info("Live connection opened"); socket.send(JSON.stringify({
    type: "conversation_initiation_client_data",
    conversation_config_override: { conversation: { text_only: true } },
    dynamic_variables: { intake_context: JSON.stringify({ currentDraft: {}, currentField: "startDate", previousConversation: [] }) },
  })); };
  socket.onerror = () => fail(new Error("Live date interview connection failed"));
  socket.onclose = event => {
    if (step < steps.length) fail(new Error(`Live date interview closed before completion (${event.code}): ${event.reason}`));
  };
  socket.onmessage = ({ data }) => {
    try {
      const event = JSON.parse(data);
      if (!["audio", "ping"].includes(event.type)) console.info(`Event: ${event.type}`);
      if (event.type === "ping") socket.send(JSON.stringify({ type: "pong", event_id: event.ping_event.event_id }));
      if (event.type !== "agent_response") return;
      const reply = event.agent_response_event.agent_response;
      transcript.push({ role: "assistant", content: reply });
      console.info(`Guide: ${reply}`);
      if (step >= 0) steps[step].check(reply);
      step++;
      if (step === steps.length) { clearTimeout(timer); socket.close(); resolve(); return; }
      const text = steps[step].input;
      transcript.push({ role: "user", content: text });
      socket.send(JSON.stringify({ type: "user_message", text }));
    } catch (error) { fail(error); }
  };
});
const response = await fetch("http://localhost:80/api/intake/voice/extract", {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ turns: transcript, context: {} }), signal: AbortSignal.timeout(90000),
});
assert.equal(response.status, 200);
const result = await response.json();
const dates = Object.fromEntries(result.changes.filter(c => /^(startDate|endDate)$/.test(c.field)).map(c => [c.field, c.value]));
assert.deepEqual(dates, { startDate: "2027-06-09", endDate: "2027-06-13" });
console.info("PASS: live interviewer clarified both years, confirmed complete dates, and handed off correct date suggestions");
