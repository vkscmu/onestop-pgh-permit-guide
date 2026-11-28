import { Router, type IRouter } from "express";
import healthRouter from "./health";
import intakeRouter from "./intake";
import authRouter from "./auth";
import documentsRouter from "./documents";
import permitDraftRouter from "./permit-draft";
import operatorRouter from "./operator";
import workflowDraftRouter from "./workflow-drafts";

const router: IRouter = Router();

router.use(healthRouter);
router.use(intakeRouter);
router.use(authRouter);
router.use(documentsRouter);
router.use(permitDraftRouter);
router.use(workflowDraftRouter);
router.use(operatorRouter);

export default router;
