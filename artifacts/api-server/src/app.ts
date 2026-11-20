import express, { type Express } from "express";
import cookieParser from "cookie-parser";
import { authMiddleware } from "./middlewares/authMiddleware";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import voiceRouter from "./routes/voice";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
// Artifacts share an origin. Do not enable credentialed cross-origin uploads.
app.use(cookieParser());
app.use("/api", voiceRouter);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(authMiddleware);

app.use("/api", router);

export default app;
