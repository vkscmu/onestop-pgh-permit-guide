import { ReplitConnectors } from "@replit/connectors-sdk";
import { deepStrictEqual } from "node:assert";
import { PERMIT_AGENT_ID } from "../src/lib/voice-agent";
import { withPermitNeedPolicy } from "../src/lib/permit-need-context";

// Explicit maintenance only: preserve the existing agent, dates, voice and privacy.
const connector = new ReplitConnectors();
const path = `/v1/convai/agents/${encodeURIComponent(PERMIT_AGENT_ID)}`;
async function readAgent() {
  const response = await connector.proxy("elevenlabs", path, { method: "GET" });
  if (!response.ok) throw new Error(`Cannot read permit interviewer (${response.status})`);
  return await response.json() as {
    conversation_config: { agent: { prompt: { prompt: string; [key: string]: unknown }; [key: string]: unknown }; [key: string]: unknown };
    platform_settings: unknown;
  };
}
const before = await readAgent();
const prompt = withPermitNeedPolicy(before.conversation_config.agent.prompt.prompt);
if (prompt !== before.conversation_config.agent.prompt.prompt) {
  const config = { ...before.conversation_config, agent: {
    ...before.conversation_config.agent,
    prompt: { ...before.conversation_config.agent.prompt, prompt },
  } };
  const response = await connector.proxy("elevenlabs", path, {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ conversation_config: config, version_description: "Screen for possible permit exemptions using official PLI guidance" }),
  });
  if (!response.ok) throw new Error(`Cannot update permit interviewer (${response.status})`);
  const after = await readAgent();
  deepStrictEqual(after.conversation_config, config, "Unexpected conversation settings change");
  deepStrictEqual(after.platform_settings, before.platform_settings, "Unexpected platform settings change");
  console.log("Verified permit-need guidance on the live interviewer; other settings preserved.");
} else {
  console.log("Live interviewer already has the current permit-need guidance.");
}
