import { Router, type IRouter } from "express";
import healthRouter from "./health";
import intakeRouter from "./intake";
import authRouter from "./auth";
import documentsRouter from "./documents";

const router: IRouter = Router();

router.use(healthRouter);
router.use(intakeRouter);
router.use(authRouter);
router.use(documentsRouter);

export default router;
