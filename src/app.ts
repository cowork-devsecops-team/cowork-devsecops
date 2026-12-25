import express from "express";
import express, { type RequestHandler } from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { config } from "./config";
import { authRouter } from "./routes/auth";
import { notFound, errorHandler } from "./middleware/errors";

export function createApp() {
  const app = express();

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

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  app.use("/auth", authRouter);

import { healthRouter } from "./routes/health";
import { createSpacesRouter } from "./routes/spaces";
import { createBookingsRouter } from "./routes/bookings";
import { InMemoryBookingsRepository, type BookingsRepository } from "./repositories/bookings";
import { InMemorySpacesRepository } from "./repositories/spaces";
import { errorHandler, notFound } from "./middleware/errors";
import { requestLogger } from "./middleware/requestLogger";
import type { Logger } from "pino";
import { createMetricsRouter, metricsMiddleware } from "./metrics";

export interface AppDependencies {
  /** Middleware `requireAuth` du rôle A. Absent : /bookings répond 401. */
  requireAuth?: RequestHandler;
  bookings?: BookingsRepository;
  /** Logger pino injecté (tests, rôle D). Absent : logger par défaut du serveur. */
  logger?: Logger;
  /** Plafond de rate-limit injecté (tests, rôle D). Absent : RATE_LIMIT_MAX. */
  rateLimitMax?: number;
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  const bookings = deps.bookings ?? new InMemoryBookingsRepository();
  const spaces = new InMemorySpacesRepository();
  app.disable("x-powered-by");
  // En premier : meme les requetes refusees plus loin (CORS, 429) sont journalisees.
  app.use(requestLogger(deps.logger));
  app.use(metricsMiddleware);
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: "100kb" }));
  // Requetes max par minute et par adresse IP (RATE_LIMIT_MAX, 100 par defaut).
  const limit = deps.rateLimitMax ?? config.rateLimitMax;
  app.use(rateLimit({ windowMs: 60_000, limit, standardHeaders: true, legacyHeaders: false }));

  app.use("/health", healthRouter);
  app.use("/spaces", createSpacesRouter(spaces, bookings));
  app.use("/bookings", createBookingsRouter({ bookings, spaces, requireAuth: deps.requireAuth }));
  // /metrics doit rester apres les routes metier : protégé par METRICS_TOKEN en production.
  app.use("/metrics", createMetricsRouter(config.metricsToken));
  // Route a ajouter : /qr (voir openapi.yaml). Brancher requireAuth de A ici aussi.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}