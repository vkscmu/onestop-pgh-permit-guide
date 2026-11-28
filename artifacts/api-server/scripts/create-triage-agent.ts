import { ReplitConnectors } from "@replit/connectors-sdk";
import { deepStrictEqual } from "node:assert";
import { PERMIT_AGENT_ID, PERMIT_TRIAGE_AGENT_ID } from "../src/lib/voice-agent";
import { triageVoicePrompt } from "../src/lib/permit-triage-context";

// Explicit setup/sync only, not startup/publish. Agent IDs are public configuration.
const connector = new ReplitConnectors();
if (PERMIT_TRIAGE_AGENT_ID) {
  const path = `/v1/convai/agents/${PERMIT_TRIAGE_AGENT_ID}`;
  const beforeResponse = await connector.proxy("elevenlabs", path, { method: "GET" });
  if (!beforeResponse.ok) throw new Error(`Cannot read screening agent (${beforeResponse.status})`);
  const before = await beforeResponse.json();
  if (before.conversation_config.agent.prompt.prompt !== triageVoicePrompt) {
    const config = { ...before.conversation_config, agent: {
      ...before.conversation_config.agent,
      prompt: { ...before.conversation_config.agent.prompt, prompt: triageVoicePrompt },
    } };
    const response = await connector.proxy("elevenlabs", path, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversation_config: config, version_description: "Update source-grounded permit screening and simulator guidance" }),
    });
    if (!response.ok) throw new Error(`Cannot update screening agent (${response.status})`);
    const afterResponse = await connector.proxy("elevenlabs", path, { method: "GET" });
    if (!afterResponse.ok) throw new Error(`Cannot verify screening agent (${afterResponse.status})`);
    const after = await afterResponse.json();
    deepStrictEqual(after.conversation_config, config);
    deepStrictEqual(after.platform_settings, before.platform_settings);
  }
  console.log("Verified current screening prompt; other voice and privacy settings preserved.");
} else {
const sourceResponse = await connector.proxy("elevenlabs", `/v1/convai/agents/${PERMIT_AGENT_ID}`, { method: "GET" });
if (!sourceResponse.ok) throw new Error(`Cannot read existing voice configuration (${sourceResponse.status})`);
const source = await sourceResponse.json();
const agent = source.conversation_config.agent;
const config = {
  ...source.conversation_config,
  agent: {
    ...agent,
    first_message: "Hi, I can help you check what permit or review your project might need. What work are you planning to do?",
    dynamic_variables: { dynamic_variable_placeholders: { triage_context: "No previous project conversation." } },
    prompt: {
      ...agent.prompt, prompt: triageVoicePrompt,
      tools: [], tool_ids: [], mcp_server_ids: [], native_mcp_server_ids: [],
      knowledge_base: [], rag: { ...agent.prompt.rag, enabled: false },
    },
  },
};
const createdResponse = await connector.proxy("elevenlabs", "/v1/convai/agents/create", {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    name: "OneStopPGH - Do I need a permit",
    conversation_config: config, platform_settings: source.platform_settings,
    tags: ["onestoppgh", "permit-screening"],
  }),
});
if (!createdResponse.ok) {
  const failure = await createdResponse.json();
  const fields = Array.isArray(failure.detail) ? failure.detail.map((d: { loc?: unknown; msg?: unknown }) => ({ field: d.loc, message: d.msg })) : [];
  throw new Error(`Cannot create screening agent (${createdResponse.status}): ${JSON.stringify(fields)}`);
}
const created = await createdResponse.json() as { agent_id: string };
const verifiedResponse = await connector.proxy("elevenlabs", `/v1/convai/agents/${created.agent_id}`, { method: "GET" });
if (!verifiedResponse.ok) throw new Error(`Cannot verify new screening agent (${verifiedResponse.status})`);
const verified = await verifiedResponse.json();
deepStrictEqual(verified.conversation_config, config, "Unexpected screening conversation settings");
deepStrictEqual(verified.platform_settings, source.platform_settings, "Voice privacy/limits did not match the existing pilot");
console.log(`Verified new permit-screening agent: ${created.agent_id}`);
}
