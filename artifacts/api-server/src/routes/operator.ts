import { Router, type IRouter } from "express";
import { GetVoiceCapacityResponse } from "@workspace/api-zod";
import { isVoiceOperator } from "../lib/operators";
import { voiceCapacity } from "../lib/voice-capacity";

const router: IRouter = Router();

router.get("/operator/voice-capacity", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  if (!req.user) { res.status(401).json({ error: "Log in with an operator account." }); return; }
  if (!isVoiceOperator(req.user.id)) {
    // Returning the caller's own account ID lets an administrator add it.
    res.status(403).json({ error: "This account is not a pilot operator.", accountId: req.user.id }); return;
  }
  try {
    res.json(GetVoiceCapacityResponse.parse(await voiceCapacity()));
  } catch {
    req.log.warn("Voice capacity summary unavailable");
    res.status(503).json({ error: "Capacity data is unavailable. Voice admission also fails closed while storage is down." });
  }
});

export default router;
