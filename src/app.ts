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
import { createBookingPaymentsRouter, createPaymentWebhookRouter } from "./routes/payments";
import { createBookingQrRouter, createQrVerificationRouter } from "./routes/qr";
import { InMemoryBookingsRepository, type BookingsRepository } from "./repositories/bookings";
import { InMemorySpacesRepository } from "./repositories/spaces";
import { SqlitePaymentsRepository } from "./repositories/payments";
import { createMetricsRouter, metricsMiddleware } from "./metrics";
import { logger } from "./logger";
import { requestLogger } from "./middleware/requestLogger";
import { notFound, errorHandler } from "./middleware/errors";
import { requireCsrf } from "./middleware/requireCsrf";
import { db } from "./db";
import { createPaymentGateway, type PaymentGateway } from "./services/hyperswitch";
import { InMemoryScanStore, type ScanStore } from "./services/qr";

// [FIX : intégration des services] Conserve l'injection utilisée par les tests et les routes réservées.
export interface AppDependencies {
  requireAuth?: RequestHandler;
  bookings?: BookingsRepository;
  payments?: SqlitePaymentsRepository;
  paymentGateway?: PaymentGateway;
  webhookSecret?: string;
  paymentReturnUrl?: string;
  scanStore?: ScanStore;
  logger?: Logger;
  rateLimitMax?: number;
}

// [SÉCURITÉ : middleware HTTP] Préserve CORS explicite, les journaux, les métriques et le proxy strict.
export function createApp(deps: AppDependencies = {}) {
  const app = express();
  const bookings = deps.bookings ?? new InMemoryBookingsRepository();
  const payments = deps.payments ?? new SqlitePaymentsRepository(db);
  const spaces = new InMemorySpacesRepository();
  const paymentGateway = deps.paymentGateway ?? createPaymentGateway({
    mode: config.paymentsMode,
    baseUrl: config.hyperswitchBaseUrl,
    apiKey: config.hyperswitchApiKey,
    timeoutMs: config.hyperswitchTimeoutMs,
    nodeEnv: config.nodeEnv,
  });
  const scanStore = deps.scanStore ?? new InMemoryScanStore();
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

  // [SÉCURITÉ : ordre auth/CSRF] Le routeur paiement vérifie la session puis le CSRF;
  // cela conserve 401 sans session et 403 avec session mais sans jeton CSRF.
  const generalLimit = deps.rateLimitMax ?? config.rateLimitMax;
  app.use(rateLimit({ windowMs: 60_000, limit: generalLimit, standardHeaders: true, legacyHeaders: false }));
  app.use("/bookings", createBookingPaymentsRouter({
    bookings,
    payments,
    gateway: paymentGateway,
    requireAuth: deps.requireAuth,
    requireCsrf,
    returnUrl: deps.paymentReturnUrl ?? config.paymentsReturnUrl,
  }));

  // [SÉCURITÉ : CSRF global] requireCsrf est appliqué directement ici pour que CodeQL trace
  // la protection depuis cookieParser() vers tous les handlers. Les méthodes GET/HEAD/OPTIONS
  // sont exemptées à l'intérieur de requireCsrf ; toutes les mutations passent la validation
  // cookie/en-tête avant d'atteindre n'importe quel router.
  app.use(requireCsrf);

  // [FIX : routes existantes] Monte santé, espaces, réservations, métriques et authentification.
  app.use("/health", healthRouter);
  app.use("/spaces", createSpacesRouter(spaces, bookings));
  app.use("/bookings", createBookingsRouter({ bookings, spaces, requireAuth: deps.requireAuth }));
  app.use("/bookings", createBookingQrRouter({ bookings, requireAuth: deps.requireAuth }));
  app.use("/qr", createQrVerificationRouter({ bookings, scans: scanStore, requireAuth: deps.requireAuth }));
  app.use("/metrics", createMetricsRouter(config.metricsToken));
  app.use("/auth", authRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
