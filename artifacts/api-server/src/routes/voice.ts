import { Router, json, type IRouter } from "express";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { ExtractVoiceFieldsBody, ExtractVoiceFieldsResponse, StartVoiceSessionResponse } from "@workspace/api-zod";
import { extractPermitFields } from "../lib/voice-extraction";
import { PERMIT_AGENT_ID } from "../lib/voice-agent";

const router: IRouter = Router();
let busy = 0;
let requests = 0;
let windowStart = Date.now();
router.use("/intake/voice", json({ limit: "900kb" }), (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  if (Date.now() - windowStart > 60000) { requests = 0; windowStart = Date.now(); }
  if (busy >= 4 || requests >= 20) {
    res.status(429).json({ error: "The voice helper is busy. Please try again in a minute." }); return;
  }
  requests++; busy++;
  res.once("finish", () => { busy--; });
  next();
});

router.post("/intake/voice/session", async (req, res): Promise<void> => {
  try {
    const connectors = new ReplitConnectors();
    const response = await connectors.proxy("elevenlabs",
      `/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(PERMIT_AGENT_ID)}`,
      { method: "GET" });
    if (!response.ok) throw new Error("Session authorization failed");
    const data = await response.json() as { signed_url?: string };
    if (!data.signed_url?.startsWith("wss://")) throw new Error("Missing signed URL");
    res.json(StartVoiceSessionResponse.parse({ signedUrl: data.signed_url }));
  } catch {
    req.log.warn("ElevenLabs session unavailable");
    res.status(503).json({ error: "The live voice agent could not connect. Please try again or use typed help. Your form is unchanged." });
  }
});

router.post("/intake/voice/extract", async (req, res): Promise<void> => {
  const parsed = ExtractVoiceFieldsBody.safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data.context).length > 20) {
    res.status(400).json({ error: "The conversation is too long or incomplete. Start a new conversation or enter the remaining answers directly." }); return;
  }
  if (!parsed.data.turns.some(t => t.role === "user" && t.content.trim())) {
    res.status(400).json({ error: "No resident answers were heard. Please speak with the helper before reviewing." }); return;
  }
  try {
    res.json(ExtractVoiceFieldsResponse.parse(await extractPermitFields(parsed.data)));
  } catch {
    req.log.warn("Conversation field extraction unavailable");
    res.status(503).json({ error: "The form-review agent could not prepare suggestions. Your conversation is still here. Please retry." });
  }
});
export default router;
