import express, { type RequestHandler } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import type { Logger } from "pino";
import { config } from "./config";
import { authRouter } from "./routes/auth";
import { healthRouter } from "./routes/health";
import { createSpacesRouter } from "./routes/spaces";
import { createBookingsRouter } from "./routes/bookings";
import { InMemoryBookingsRepository, type BookingsRepository } from "./repositories/bookings";
import { InMemorySpacesRepository } from "./repositories/spaces";
import { createMetricsRouter, metricsMiddleware } from "./metrics";
import { logger } from "./logger";
import { requestLogger } from "./middleware/requestLogger";
import { notFound, errorHandler } from "./middleware/errors";
import { csrfOnMutations } from "./middleware/requireCsrf";

// [FIX : intégration des services] Conserve l'injection utilisée par les tests et les routes réservées.
export interface AppDependencies {
  requireAuth?: RequestHandler;
  bookings?: BookingsRepository;
  logger?: Logger;
  rateLimitMax?: number;
}

// [SÉCURITÉ : middleware HTTP] Préserve CORS explicite, les journaux, les métriques et le proxy strict.
export function createApp(deps: AppDependencies = {}) {
  const app = express();
  const bookings = deps.bookings ?? new InMemoryBookingsRepository();
  const spaces = new InMemorySpacesRepository();
  const requestLog = deps.logger ?? logger;

  app.set("trust proxy", config.trustProxy);
  app.disable("x-powered-by");
  app.use(requestLogger(requestLog));
  app.use(metricsMiddleware);
  app.use(helmet());
  app.use(cors({
    origin: config.corsOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-CSRF-Token"],
  }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  // [SÉCURITÉ : CSRF global] Protège toutes les mutations (POST, PUT, PATCH, DELETE) sur l'ensemble
  // de l'app ; GET, HEAD et OPTIONS sont exemptés. Satisfait l'analyse de flux statique de CodeQL
  // en plaçant le middleware CSRF immédiatement après cookieParser().
  app.use(csrfOnMutations);

  // [SÉCURITÉ : limiteur API] Le plafond global reste configurable et expose les en-têtes standard.
  const generalLimit = deps.rateLimitMax ?? config.rateLimitMax;
  app.use(rateLimit({ windowMs: 60_000, limit: generalLimit, standardHeaders: true, legacyHeaders: false }));

  // [FIX : routes existantes] Monte santé, espaces, réservations, métriques et authentification.
  app.use("/health", healthRouter);
  app.use("/spaces", createSpacesRouter(spaces, bookings));
  app.use("/bookings", createBookingsRouter({ bookings, spaces, requireAuth: deps.requireAuth }));
  app.use("/metrics", createMetricsRouter(config.metricsToken));
  app.use("/auth", authRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
