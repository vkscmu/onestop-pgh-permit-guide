import { ReplitConnectors } from "@replit/connectors-sdk";
import { deepStrictEqual } from "node:assert";
import { PERMIT_AGENT_ID } from "../src/lib/voice-agent";
import { withDatePolicy } from "../src/lib/voice-date-policy";
import { logger } from "../src/lib/logger";

// Explicit maintenance command, never run at startup or automatically on publish.
const connector = new ReplitConnectors();
const path = `/v1/convai/agents/${encodeURIComponent(PERMIT_AGENT_ID)}`;
async function readAgent() {
  const response = await connector.proxy("elevenlabs", path, { method: "GET" });
  if (!response.ok) throw new Error(`Cannot read the permit interviewer (${response.status})`);
  return await response.json() as {
    conversation_config: { agent: { prompt: { prompt: string; [key: string]: unknown }; [key: string]: unknown }; [key: string]: unknown };
    platform_settings: unknown;
  };
}
const before = await readAgent();
const current = before.conversation_config.agent.prompt.prompt;
const prompt = withDatePolicy(current);
if (current !== prompt) {
  const config = {
    ...before.conversation_config,
    agent: { ...before.conversation_config.agent, prompt: { ...before.conversation_config.agent.prompt, prompt } },
  };
  const response = await connector.proxy("elevenlabs", path, {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ conversation_config: config, version_description: "Ask for and confirm complete start and end dates" }),
  });
  if (!response.ok) throw new Error(`Cannot update the permit interviewer (${response.status})`);
  const after = await readAgent();
  deepStrictEqual(after.conversation_config, config, "Unexpected change to conversation settings");
  deepStrictEqual(after.platform_settings, before.platform_settings, "Unexpected change to privacy or platform settings");
  logger.info("Updated the dedicated permit interviewer date policy; other settings preserved");
} else {
  logger.info("Dedicated permit interviewer already has the current date policy");
}
