import express, { type RequestHandler } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit, { type RateLimitRequestHandler } from "express-rate-limit";
import type { Logger } from "pino";
import { config } from "./config";
import { createDefaultAuthRouter } from "./auth-default";
import { healthRouter } from "./routes/health";
import { createSpacesRouter } from "./routes/spaces";
import { createBookingsRouter } from "./routes/bookings";
import { createQrRouter } from "./routes/qr";
import { InMemoryBookingsRepository, type BookingsRepository } from "./repositories/bookings";
import { InMemorySpacesRepository, type SpacesRepository } from "./repositories/spaces";
import { InMemoryScanStore, type ScanStore } from "./services/qr";
import { createMetricsRouter, metricsMiddleware } from "./metrics";
import { logger } from "./logger";
import { requestLogger } from "./middleware/requestLogger";
import { notFound, errorHandler } from "./middleware/errors";
import { requireCsrf } from "./middleware/requireCsrf";

// [FIX : intégration des services] Conserve l'injection utilisée par les tests et les routes réservées.
export interface AppDependencies {
  requireAuth?: RequestHandler;
  bookings?: BookingsRepository;
  spaces?: SpacesRepository;
  bookingRateLimit?: RateLimitRequestHandler;
  scanStore?: ScanStore;
  requireManager?: RequestHandler;
  qrVerifyRateLimit?: RateLimitRequestHandler;
  qrNowSeconds?: () => number;
  /** Router /auth injecté (PostgreSQL en production). Absent : repli SQLite différé (tests/dev). */
  authRouter?: RequestHandler;
  /** Logger pino injecté (tests, rôle D). Absent : logger par défaut du serveur. */
  logger?: Logger;
  rateLimitMax?: number;
}

// [SÉCURITÉ : middleware HTTP] Préserve CORS explicite, les journaux, les métriques et le proxy strict.
export function createApp(deps: AppDependencies = {}) {
  const app = express();
  const bookings = deps.bookings ?? new InMemoryBookingsRepository();
  const spaces = deps.spaces ?? new InMemorySpacesRepository();
  const scanStore = deps.scanStore ?? new InMemoryScanStore();
  const requestLog = deps.logger ?? logger;

  app.set("trust proxy", config.trustProxy);
  app.disable("x-powered-by");

  // En premier : même les requêtes refusées plus loin (CORS, 429) sont journalisées.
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
  // [SÉCURITÉ : CSRF global] requireCsrf est appliqué directement ici pour que CodeQL trace
  // la protection depuis cookieParser() vers tous les handlers. Les méthodes GET/HEAD/OPTIONS
  // sont exemptées à l'intérieur de requireCsrf ; toutes les mutations passent la validation
  // cookie/en-tête avant d'atteindre n'importe quel router.
  app.use(requireCsrf);

  // [SÉCURITÉ : limiteur API] Le plafond global reste configurable et expose les en-têtes standard.
  const generalLimit = deps.rateLimitMax ?? config.rateLimitMax;
  app.use(rateLimit({ windowMs: 60_000, limit: generalLimit, standardHeaders: true, legacyHeaders: false }));

  // [FIX : routes existantes] Monte santé, métriques, espaces, réservations, QR et authentification.
  app.use("/health", healthRouter);
  app.use("/metrics", createMetricsRouter(config.metricsToken));
  app.use("/spaces", createSpacesRouter(spaces, bookings));
  app.use("/bookings", createBookingsRouter({
    bookings,
    spaces,
    requireAuth: deps.requireAuth,
    rateLimit: deps.bookingRateLimit,
  }));
  app.use("/qr", createQrRouter({
    scanStore,
    requireAuth: deps.requireAuth,
    requireManager: deps.requireManager,
    rateLimit: deps.qrVerifyRateLimit,
    nowSeconds: deps.qrNowSeconds,
  }));
  app.use("/auth", deps.authRouter ?? createDefaultAuthRouter());

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
