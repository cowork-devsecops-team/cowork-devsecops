import express, { type RequestHandler } from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { type RateLimitRequestHandler } from "express-rate-limit";
import { config } from "./config";
import { healthRouter } from "./routes/health";
import { createSpacesRouter } from "./routes/spaces";
import { createBookingsRouter } from "./routes/bookings";
import { InMemoryBookingsRepository, type BookingsRepository } from "./repositories/bookings";
import { InMemorySpacesRepository } from "./repositories/spaces";
import { errorHandler, notFound } from "./middleware/errors";

export interface AppDependencies {
  /** Middleware `requireAuth` du rôle A. Absent : /bookings répond 401. */
  requireAuth?: RequestHandler;
  bookings?: BookingsRepository;
  /** Rate limiter pour POST /bookings. Absent : défaut 10 req/min/IP actif. */
  bookingRateLimit?: RateLimitRequestHandler;
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  const bookings = deps.bookings ?? new InMemoryBookingsRepository();
  const spaces = new InMemorySpacesRepository();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: "100kb" }));
  app.use(rateLimit({ windowMs: 60_000, limit: 100, standardHeaders: true, legacyHeaders: false }));

  app.use("/health", healthRouter);
  app.use("/spaces", createSpacesRouter(spaces, bookings));
  app.use("/bookings", createBookingsRouter({ bookings, spaces, requireAuth: deps.requireAuth, rateLimit: deps.bookingRateLimit }));
  // Route a ajouter : /qr (voir openapi.yaml). Brancher requireAuth de A ici aussi.

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
