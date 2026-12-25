import express, { type RequestHandler } from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit, { type RateLimitRequestHandler } from "express-rate-limit";
import type { Logger } from "pino";
import { config } from "./config";
import { healthRouter } from "./routes/health";
import { createSpacesRouter } from "./routes/spaces";
import { createBookingsRouter } from "./routes/bookings";
import { createQrRouter } from "./routes/qr";
import { InMemoryBookingsRepository, type BookingsRepository } from "./repositories/bookings";
import { InMemorySpacesRepository, type SpacesRepository } from "./repositories/spaces";
import { InMemoryScanStore, type ScanStore } from "./services/qr";
import { errorHandler, notFound } from "./middleware/errors";
import { requestLogger } from "./middleware/requestLogger";
import { createMetricsRouter, metricsMiddleware } from "./metrics";

export interface AppDependencies {
  requireAuth?: RequestHandler;
  bookings?: BookingsRepository;
  spaces?: SpacesRepository;
  bookingRateLimit?: RateLimitRequestHandler;
  scanStore?: ScanStore;
  requireManager?: RequestHandler;
  qrVerifyRateLimit?: RateLimitRequestHandler;
  qrNowSeconds?: () => number;
  logger?: Logger;
  rateLimitMax?: number;
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  const bookings = deps.bookings ?? new InMemoryBookingsRepository();
  const spaces = deps.spaces ?? new InMemorySpacesRepository();
  const scanStore = deps.scanStore ?? new InMemoryScanStore();

  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);

  // Journaliser aussi les requetes refusees par les middlewares suivants.
  app.use(requestLogger(deps.logger));
  app.use(metricsMiddleware);
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: "100kb" }));
  app.use(rateLimit({
    windowMs: 60_000,
    limit: deps.rateLimitMax ?? config.rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
  }));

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

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
