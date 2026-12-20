import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { config } from "./config";
import { healthRouter } from "./routes/health";
import { authRouter } from "./routes/auth";
import { errorHandler, notFound } from "./middleware/errors";
import { requestLogger } from "./middleware/requestLogger";
import type { Logger } from "pino";
import { createMetricsRouter, metricsMiddleware } from "./metrics";

export function createApp(options: { logger?: Logger } = {}) {
  const app = express();
  app.disable("x-powered-by");
  // En premier : meme les requetes refusees plus loin (CORS, 429) sont journalisees.
  app.use(requestLogger(options.logger));
  app.use(metricsMiddleware);
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: "100kb" }));
  app.use(rateLimit({ windowMs: 60_000, limit: 100, standardHeaders: true, legacyHeaders: false }));

  app.use("/health", healthRouter);
  app.use("/auth", authRouter);
  app.use("/metrics", createMetricsRouter(config.metricsToken));
  // Routes a ajouter, dans cet ordre : /spaces, /bookings, /qr  (voir openapi.yaml)

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
