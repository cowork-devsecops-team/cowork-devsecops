import express, { type RequestHandler } from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { type RateLimitRequestHandler } from "express-rate-limit";
import { config } from "./config";
import { healthRouter } from "./routes/health";
import { createSpacesRouter } from "./routes/spaces";
import { createBookingsRouter } from "./routes/bookings";
import { createQrRouter } from "./routes/qr";
import { InMemoryBookingsRepository, type BookingsRepository } from "./repositories/bookings";
import { InMemorySpacesRepository } from "./repositories/spaces";
import { InMemoryScanStore, type ScanStore } from "./services/qr";
import { errorHandler, notFound } from "./middleware/errors";

export interface AppDependencies {
  /** Middleware `requireAuth` du rôle A. Absent : /bookings répond 401. */
  requireAuth?: RequestHandler;
  bookings?: BookingsRepository;
  /** Rate limiter pour POST /bookings. Absent : défaut 10 req/min/IP actif. */
  bookingRateLimit?: RateLimitRequestHandler;
  /** Anti-rejeu des QR : un même jti n'est accepté qu'une fois. */
  scanStore?: ScanStore;
  /** Middleware `requireManager` du rôle A (rôle gestionnaire). Absent : /qr/verify répond 403. */
  requireManager?: RequestHandler;
  /** Rate limiter pour POST /qr/verify. Absent : défaut 10 req/min/IP actif. */
  qrVerifyRateLimit?: RateLimitRequestHandler;
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  const bookings = deps.bookings ?? new InMemoryBookingsRepository();
  const spaces = new InMemorySpacesRepository();
  const scanStore = deps.scanStore ?? new InMemoryScanStore();
  app.disable("x-powered-by");
  // Proxy de confiance : posé AVANT les middlewares de limitation de débit pour
  // que req.ip reflète le client réel derrière le reverse proxy (TRUST_PROXY).
  // 0 par défaut : comportement local inchangé quand aucun proxy n'est devant.
  app.set("trust proxy", config.trustProxy);
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: "100kb" }));
  app.use(rateLimit({ windowMs: 60_000, limit: 100, standardHeaders: true, legacyHeaders: false }));

  app.use("/health", healthRouter);
  app.use("/spaces", createSpacesRouter(spaces, bookings));
  app.use("/bookings", createBookingsRouter({ bookings, spaces, requireAuth: deps.requireAuth, rateLimit: deps.bookingRateLimit }));
  app.use("/qr", createQrRouter({ scanStore, requireAuth: deps.requireAuth, requireManager: deps.requireManager, rateLimit: deps.qrVerifyRateLimit }));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
