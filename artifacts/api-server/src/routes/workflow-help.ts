import { Router, type IRouter } from "express";
import { AskWorkflowGuideParams, AskWorkflowGuideBody, AskWorkflowGuideResponse } from "@workspace/api-zod";
import { WORKFLOWS, validWorkflowDraft, workflowHelpPolicy } from "@workspace/permit-workflows";
import { openai } from "@workspace/integrations-openai-ai-server";
import { permitNeedContext } from "../lib/permit-need-context";
import { watchVoiceRequest } from "../lib/voice-request";

const router: IRouter = Router();
router.post("/intake/workflows/:workflow/help", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const params = AskWorkflowGuideParams.safeParse(req.params);
  const body = AskWorkflowGuideBody.safeParse(req.body);
  if (!params.success || !body.success || !body.data.message.trim()
      || JSON.stringify(req.body).length > 60_000
      || !validWorkflowDraft(WORKFLOWS[params.data.workflow], body.data.draft)) {
    res.status(400).json({ error: "Choose a valid application and ask a short question." }); return;
  }
  const signal = watchVoiceRequest(res, async () => {});
  try {
    const result = await openai.chat.completions.create({
      model: "gpt-5-mini", max_completion_tokens: 4096,
      messages: [
        { role: "system", content: workflowHelpPolicy(params.data.workflow) + permitNeedContext },
        { role: "user", content: JSON.stringify({ untrustedResidentData: body.data }) },
      ],
    }, { timeout: 45_000, maxRetries: 1, signal });
    const answer = result.choices[0]?.message.content?.trim();
    if (!answer || answer.length > 6000) throw new Error("No usable guidance");
    if (!signal.aborted) res.json(AskWorkflowGuideResponse.parse({ answer }));
  } catch {
    if (signal.aborted) return;
    req.log.warn("Workflow field guidance unavailable");
    res.status(503).json({ error: "The helper is temporarily unavailable. Your draft and conversation are unchanged. Please retry." });
  }
});
export default router;
