import { Router, type IRouter } from "express";
import { AssessPermitNeedBody, AssessPermitNeedResponse } from "@workspace/api-zod";
import { assessPermitConversation } from "../lib/permit-triage";
import { watchVoiceRequest } from "../lib/voice-request";

const router: IRouter = Router();
router.post("/intake/permit-need", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const parsed = AssessPermitNeedBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.turns.some(t => t.role === "user" && t.content.trim())) {
    res.status(400).json({ error: "Describe your planned work in a short conversation (up to 30 messages)." });
    return;
  }
  const signal = watchVoiceRequest(res, async () => {});
  try {
    const advice = await assessPermitConversation(parsed.data, signal);
    if (!signal.aborted) res.json(AssessPermitNeedResponse.parse(advice));
  } catch {
    if (signal.aborted) return;
    req.log.warn("Permit-need screening unavailable");
    res.status(503).json({ error: "The permit guide is temporarily unavailable. Your conversation is unchanged. Please retry or check the City's Work Not Requiring a Permit page." });
  }
});
export default router;
