import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import type { Logger } from "pino";
import { config } from "./config";
import { authRouter } from "./routes/auth";
import { healthRouter } from "./routes/health";
import { createMetricsRouter, metricsMiddleware } from "./metrics";
import { logger } from "./logger";
import { requestLogger } from "./middleware/requestLogger";
import { notFound, errorHandler } from "./middleware/errors";

// [FIX : compatibilité des tests et injection du logger HTTP]
export interface AppOptions {
  logger?: Logger;
}

// [FIX : restaurer les middlewares de sécurité, d'observabilité et leur injection]
export function createApp(options: AppOptions = {}) {
  const app = express();
  const requestLog = options.logger ?? logger;

  // [SÉCURITÉ : IP source] La confiance proxy reste désactivée par défaut.
  app.set("trust proxy", config.trustProxy);

  // [SÉCURITÉ : en-têtes HTTP de protection]
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(requestLogger(requestLog));
  app.use(metricsMiddleware);

  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "X-CSRF-Token"],
    })
  );

  app.use(express.json());
  app.use(cookieParser());

  // [FIX : conserver le contrat de santé et exposer les métriques existantes]
  app.use("/health", healthRouter);
  app.use("/metrics", createMetricsRouter(process.env.METRICS_TOKEN));

  app.use("/auth", authRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
