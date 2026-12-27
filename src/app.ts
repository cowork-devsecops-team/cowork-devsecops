import express, { type RequestHandler } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit, { type RateLimitRequestHandler } from "express-rate-limit";
import type { Logger } from "pino";
import { config } from "./config";
import { logger } from "./logger";
import { createDefaultAuthRouter } from "./auth-default";
import { healthRouter } from "./routes/health";
import { createSpacesRouter } from "./routes/spaces";
import { createBookingsRouter } from "./routes/bookings";
import { createBookingPaymentsRouter, createPaymentWebhookRouter } from "./routes/payments";
import { createBookingQrRouter, createQrRouter } from "./routes/qr";
import { requestLogger } from "./middleware/requestLogger";
import { metricsMiddleware, createMetricsRouter } from "./metrics";
import { notFound, errorHandler } from "./middleware/errors";
import { requireCsrf } from "./middleware/requireCsrf";
import { InMemoryBookingsRepository, type BookingsRepository } from "./repositories/bookings";
import { InMemorySpacesRepository, type SpacesRepository } from "./repositories/spaces";
import { SqlitePaymentsRepository } from "./repositories/payments";
import { InMemoryScanStore, type ScanStore } from "./services/qr";
import { createPaymentGateway, type PaymentGateway } from "./services/hyperswitch";
import { db } from "./db";

// [FIX : intégration des services] Conserve l'injection utilisée par les tests et les routes réservées.
export interface AppDependencies {
  requireAuth?: RequestHandler;
  bookings?: BookingsRepository;
  payments?: SqlitePaymentsRepository;
  paymentGateway?: PaymentGateway;
  webhookSecret?: string;
  paymentReturnUrl?: string;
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

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  const bookings = deps.bookings ?? new InMemoryBookingsRepository();
  const spaces = deps.spaces ?? new InMemorySpacesRepository();
  const scanStore = deps.scanStore ?? new InMemoryScanStore();
  const payments = deps.payments ?? new SqlitePaymentsRepository(db);
  const paymentGateway = deps.paymentGateway ?? createPaymentGateway({
    mode: config.paymentsMode,
    baseUrl: config.hyperswitchBaseUrl,
    apiKey: config.hyperswitchApiKey,
    timeoutMs: config.hyperswitchTimeoutMs,
    nodeEnv: config.nodeEnv,
  });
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
    allowedHeaders: ["Content-Type", "X-CSRF-Token", "Idempotency-Key"],
  }));

  // [SÉCURITÉ : webhook brut] Le corps est vérifié avant JSON; la route n'utilise pas le CSRF cookie.
  app.use(
    "/payments/webhook",
    rateLimit({ windowMs: 60_000, limit: config.rateLimitMax, standardHeaders: true, legacyHeaders: false }),
    express.raw({ type: "application/json", limit: "100kb" }),
    createPaymentWebhookRouter({ payments, webhookSecret: deps.webhookSecret ?? config.hyperswitchWebhookSecret }),
  );

  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  // [SÉCURITÉ : CSRF global] Toutes les mutations passent ce middleware avant les routes.
  // Une mutation de paiement sans session continue vers requireAuth, qui répond 401.
  app.use(requireCsrf);

  const generalLimit = deps.rateLimitMax ?? config.rateLimitMax;
  app.use(rateLimit({ windowMs: 60_000, limit: generalLimit, standardHeaders: true, legacyHeaders: false }));

  // [FIX : paiements] Le routeur de paiement est monté avant le routeur générique de réservations
  // afin que /:bookingId/payment ne soit pas capturé par une route générique.
  app.use("/bookings", createBookingPaymentsRouter({
    bookings,
    payments,
    gateway: paymentGateway,
    requireAuth: deps.requireAuth,
    requireCsrf,
    returnUrl: deps.paymentReturnUrl ?? config.paymentsReturnUrl,
  }));
  app.use("/bookings", createBookingQrRouter({ bookings, requireAuth: deps.requireAuth }));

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