import { Router, json, type IRouter } from "express";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { ExtractVoiceFieldsBody, ExtractVoiceFieldsResponse, StartVoiceSessionResponse } from "@workspace/api-zod";
import { extractPermitFields } from "../lib/voice-extraction";
import { PERMIT_AGENT_ID, PERMIT_TRIAGE_AGENT_ID } from "../lib/voice-agent";
import { reserveVoice, releaseVoiceRequest, VoiceLimitError, providerFailureReason, recordProviderFailure, type VoiceOperation } from "../lib/voice-budget";
import { watchVoiceRequest } from "../lib/voice-request";

const router: IRouter = Router();
router.use("/intake/voice", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  if (!_req.user) {
    res.status(401).json({ error: "Log in to use pilot voice calls and answer review. The form and typed help do not require login." }); return;
  }
  if (_req.get("sec-fetch-site") === "cross-site" || _req.get("content-type")?.split(";")[0].trim() !== "application/json") {
    res.status(403).json({ error: "Open the permit guide to use voice help." }); return;
  }
  next();
}, json({ limit: "900kb" }));

function unavailable(res: import("express").Response, error: unknown, message: string) {
  if (res.destroyed) return;
  const wait = error instanceof VoiceLimitError ? error.retryAfter : 60;
  res.setHeader("Retry-After", wait);
  res.status(error instanceof VoiceLimitError ? 429 : 503).json({
    error: error instanceof VoiceLimitError ? error.message : message,
  });
}

// Only failures after a reservation, and not caused by the resident leaving,
// are attributed to the provider for the operator capacity view.
function noteProviderFailure(req: import("express").Request, kind: VoiceOperation, error: unknown, status?: number) {
  recordProviderFailure(kind, providerFailureReason(error, status)).catch(() => {
    req.log.warn("Voice provider failure could not be recorded");
  });
}

function issueSession(agentId: string | null): import("express").RequestHandler {
  return async (req, res): Promise<void> => {
  if (!agentId) {
    res.status(503).json({ error: "This voice guide is not configured. Typed permit screening is available." }); return;
  }
  let reserved = false;
  let disconnected: AbortSignal | undefined;
  let providerStatus: number | undefined;
  try {
    await reserveVoice(req.user!.id, "session");
    reserved = true;
    if (res.destroyed) return;
    disconnected = watchVoiceRequest(res, async () => {});
    const connectors = new ReplitConnectors();
    const response = await connectors.proxy("elevenlabs",
      `/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agentId)}`,
      { method: "GET", signal: AbortSignal.any([disconnected, AbortSignal.timeout(15_000)]) });
    if (!response.ok) { providerStatus = response.status; throw new Error("Session authorization failed"); }
    const data = await response.json() as { signed_url?: string };
    if (!data.signed_url?.startsWith("wss://")) throw new Error("Missing signed URL");
    res.json(StartVoiceSessionResponse.parse({ signedUrl: data.signed_url }));
  } catch (error) {
    if (reserved && !disconnected?.aborted) noteProviderFailure(req, "session", error, providerStatus);
    req.log.warn("ElevenLabs session unavailable");
    unavailable(res, error, "Voice could not connect. Wait at least a minute before retrying; an issued connection may reserve your slot for up to 26 minutes. Typed help is available and your form is unchanged.");
  }
  };
}
router.post("/intake/voice/session", issueSession(PERMIT_AGENT_ID));
router.post("/intake/voice/triage-session", issueSession(PERMIT_TRIAGE_AGENT_ID));

router.post("/intake/voice/extract", async (req, res): Promise<void> => {
  const parsed = ExtractVoiceFieldsBody.safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data.context).length > 20) {
    res.status(400).json({ error: "The conversation is too long or incomplete. Start a new conversation or enter the remaining answers directly." }); return;
  }
  if (!parsed.data.turns.some(t => t.role === "user" && t.content.trim())) {
    res.status(400).json({ error: "No resident answers were heard. Please speak with the helper before reviewing." }); return;
  }
  let signal: AbortSignal | undefined;
  try {
    const id = await reserveVoice(req.user!.id, "extract");
    signal = watchVoiceRequest(res, () => releaseVoiceRequest(id).catch(() => {
      req.log.warn("Voice request release unavailable; lease will expire");
    }));
    if (signal.aborted) return;
    res.json(ExtractVoiceFieldsResponse.parse(await extractPermitFields(parsed.data, signal)));
  } catch (error) {
    if (signal && !signal.aborted) noteProviderFailure(req, "extract", error);
    req.log.warn("Conversation field extraction unavailable");
    unavailable(res, error, "Answer review is unavailable. Try again in a minute. Your conversation is still here; the form and typed help remain available.");
  }
});
export default router;
