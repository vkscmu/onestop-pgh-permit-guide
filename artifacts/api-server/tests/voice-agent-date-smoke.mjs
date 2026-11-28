// Opt-in paid hosted interviewer verification. Typed turns, NOT microphone/audio testing.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { dateScenarios } from "./voice-agent-date-scenarios.mjs";

export const API = "http://localhost:80/api/intake/voice";
export const SESSION_MS = 120_000;
const REQUEST_MS = 90_000;
function safeFailure(error) {
  if (error.code === "VOICE_CHECK_BLOCKED") return error.message;
  if (error.name === "AssertionError" || error.message?.startsWith("Paid check disabled.")) return error.message;
  // Our fixed error messages are safe; SDK/WebSocket/JSON errors are not.
  if (/^(Live date interview (?:timed out|initialization failed|connection failed)|Provider reported a live interview error|Live interview closed before completion \(code \d+\))$/.test(error.message)) return error.message;
  return "Live date verification failed. No pass recorded; inspect the evidence report.";
}

/** One bounded connection, with a strict user-turn/agent-response sequence.
 * Extraction snapshots are copied at the real turn boundaries, never fabricated.
 * They are extracted after closing the paid socket, not while it idles.
 */
export async function interview(scenario, {
  fetchImpl = fetch, Socket = WebSocket, timeoutMs = SESSION_MS,
  onReply = reply => console.info(`Guide: ${reply}`),
} = {}) {
  const session = await fetchImpl(`${API}/session`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: "{}", signal: AbortSignal.timeout(15_000),
  });
  assert.equal(session.status, 200, "Live session authorization failed");
  const { signedUrl } = await session.json();
  assert.ok(typeof signedUrl === "string" && signedUrl.startsWith("wss://"), "Missing live connection URL");
  const transcript = [];
  const snapshots = [];
  const socket = new Socket(signedUrl);
  let conversationId;
  try {
    await new Promise((resolveInterview, reject) => {
      let step = -1;
      let settled = false;
      const finish = error => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        error ? reject(error) : resolveInterview();
      };
      const timer = setTimeout(() => finish(new Error("Live date interview timed out")), timeoutMs);
      socket.onopen = () => {
        try {
          socket.send(JSON.stringify({
            type: "conversation_initiation_client_data",
            conversation_config_override: { conversation: { text_only: true } },
            dynamic_variables: { intake_context: JSON.stringify({
              currentDraft: {}, currentField: "startDate", previousConversation: [],
            }) },
          }));
        } catch { finish(new Error("Live date interview initialization failed")); }
      };
      socket.onerror = () => finish(new Error("Live date interview connection failed"));
      // Do not log close reasons or signed URLs: provider errors can contain credentials.
      socket.onclose = event => finish(new Error(`Live interview closed before completion (code ${event.code})`));
      socket.onmessage = ({ data }) => {
        if (settled) return;
        try {
          const event = JSON.parse(data);
          if (event.type === "ping") {
            socket.send(JSON.stringify({ type: "pong", event_id: event.ping_event.event_id }));
          }
          if (event.type === "conversation_initiation_metadata") {
            conversationId = event.conversation_initiation_metadata_event?.conversation_id;
          }
          if (event.type === "error") throw new Error("Provider reported a live interview error");
          if (event.type !== "agent_response") return;
          const reply = event.agent_response_event?.agent_response;
          assert.ok(typeof reply === "string" && reply.trim(), "Empty agent response");
          transcript.push({ role: "assistant", content: reply });
          onReply(reply);
          if (step >= 0) {
            const current = scenario.steps[step];
            current.check(reply);
            if (current.expectedAfterReply) snapshots.push({
              label: current.label, expected: current.expectedAfterReply,
              turns: transcript.map(turn => ({ ...turn })),
            });
          }
          step++;
          if (step === scenario.steps.length) { finish(); return; }
          const current = scenario.steps[step];
          socket.send(JSON.stringify({ type: "user_message", text: current.input }));
          transcript.push({ role: "user", content: current.input });
          if (current.expectedAfterInput) snapshots.push({
            label: `${current.label} (before readback)`, expected: current.expectedAfterInput,
            turns: transcript.map(turn => ({ ...turn })),
          });
        } catch (error) { finish(error); }
      };
    });
    return { transcript, snapshots, conversationId };
  } catch (error) {
    error.evidence = { transcript, snapshots, conversationId };
    throw error;
  } finally {
    // Also close on assertion, timeout, early provider close, or malformed event.
    socket.close();
  }
}

export async function checkExtraction(turns, expected, fetchImpl = fetch) {
  const response = await fetchImpl(`${API}/extract`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ turns, context: {} }), signal: AbortSignal.timeout(REQUEST_MS),
  });
  assert.equal(response.status, 200, "Real extraction handoff failed");
  const result = await response.json();
  assert.ok(Array.isArray(result.changes), "Extraction did not return suggestions");
  const dateChanges = result.changes.filter(c => /^(startDate|endDate)$/.test(c.field));
  assert.equal(new Set(dateChanges.map(c => c.field)).size, dateChanges.length, "Duplicate date suggestions");
  assert.deepEqual(Object.fromEntries(dateChanges.map(c => [c.field, c.value])), expected,
    "Extracted dates do not match the latest confirmed resident answers");
  return result;
}

async function verifyHostedPolicy() {
  // Read-only: verify the real configured agent, never override the prompt in the test.
  const [{ ReplitConnectors }, { PERMIT_AGENT_ID }, { interviewDatePolicy }] = await Promise.all([
    import("@replit/connectors-sdk"),
    import("../src/lib/voice-agent.ts"),
    import("../src/lib/voice-date-policy.ts"),
  ]);
  const response = await new ReplitConnectors().proxy("elevenlabs",
    `/v1/convai/agents/${encodeURIComponent(PERMIT_AGENT_ID)}`, {
      method: "GET", signal: AbortSignal.timeout(15_000),
    });
  assert.equal(response.status, 200, "Cannot verify the dedicated hosted interviewer policy");
  const agent = await response.json();
  assert.ok(agent.conversation_config?.agent?.prompt?.prompt?.includes(interviewDatePolicy.trim()),
    "Hosted date policy differs from voice-date-policy.ts; explicitly sync and rerun");
}

export function selectScenario(ids) {
  assert.equal(ids.length, 1,
    "Choose exactly one scenario ID per invocation. Reservations last 26 minutes and one resident has only three sessions per rolling day.");
  const scenario = dateScenarios.find(c => c.id === ids[0]);
  assert.ok(scenario, "Unknown scenario ID");
  return scenario;
}

export async function main() {
  if (process.env.RUN_LIVE_VOICE_DATES !== "1") {
    throw new Error("Paid check disabled. Set RUN_LIVE_VOICE_DATES=1 to authorize one bounded text-only session and at most three extraction requests.");
  }
  const scenarios = [selectScenario(process.argv.slice(2))];
  const report = { startedAt: new Date().toISOString(), mode: "hosted-text-only", scenarios: [] };
  const reportDir = fileURLToPath(new URL("../../../generated-artifacts/voice-dates/", import.meta.url));
  await mkdir(reportDir, { recursive: true });
  const reportPath = resolve(reportDir, `live-${Date.now()}.json`);
  let fixture;
  try {
    report.stage = "development-authentication";
    const { default: { localVoiceFixture } } = await import("../dist/voice-date-live-auth.cjs");
    fixture = await localVoiceFixture();
    report.stage = "hosted-policy";
    await verifyHostedPolicy();
    // Exactly one stable fixture resident/session. Never rotate identities,
    // reset reservations, or wait/retry automatically to evade safety limits.
    for (const scenario of scenarios) {
      const record = { id: scenario.id, status: "failed", checks: [] };
      report.scenarios.push(record);
      report.stage = scenario.id;
      console.info(`RUN ${scenario.id}: ${scenario.rubric}`);
      try {
        Object.assign(record, await interview(scenario, { fetchImpl: fixture.fetchImpl }));
        for (const snapshot of record.snapshots) {
          const result = await checkExtraction(snapshot.turns, snapshot.expected, fixture.fetchImpl);
          record.checks.push({ label: snapshot.label, expected: snapshot.expected, result });
        }
        const result = await checkExtraction(record.transcript, scenario.expected, fixture.fetchImpl);
        scenario.checkResult?.(result);
        record.checks.push({ label: "final handoff", expected: scenario.expected, result });
        record.status = "passed";
        console.info(`PASS ${scenario.id}: actual interviewer turns and real extraction verified`);
      } catch (error) {
        Object.assign(record, error.evidence);
        record.error = safeFailure(error);
        // A failed final reply must not hide whether the real extraction handoff
        // was safe. Preserve the conversational failure regardless of its result.
        if (error.evidence?.transcript?.length === scenario.steps.length * 2 + 1) {
          try {
            for (const snapshot of record.snapshots) {
              const result = await checkExtraction(snapshot.turns, snapshot.expected, fixture.fetchImpl);
              record.checks.push({ label: snapshot.label, expected: snapshot.expected, result });
            }
            const result = await checkExtraction(record.transcript, scenario.expected, fixture.fetchImpl);
            scenario.checkResult?.(result);
            record.checks.push({ label: "final handoff after interview assertion failure", expected: scenario.expected, result });
          } catch (handoffError) {
            record.handoffError = safeFailure(handoffError);
          }
        }
        throw error; // Fail fast; do not spend on remaining scenarios after a failure.
      }
    }
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    // Never persist raw SDK/network errors, which may include signed URLs.
    report.error = safeFailure(error);
    throw error;
  } finally {
    try {
      await fixture?.close();
    } catch {
      report.status = "failed";
      report.error = "Temporary login session cleanup failed; its 15-minute expiry remains in place.";
      throw new Error(report.error);
    } finally {
      report.finishedAt = new Date().toISOString();
      await writeFile(reportPath, JSON.stringify(report, null, 2));
      console.info(`Fictional-turn evidence: ${reportPath}`);
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    // Assertion messages and our fixed messages are safe; never dump network errors.
    console.error(safeFailure(error));
    process.exitCode = 1;
  });
}
