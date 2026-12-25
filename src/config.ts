import { z } from "zod";

/** [SÉCURITÉ : clé QR] La valeur publique d'exemple est refusée en production. */
export const EXAMPLE_QR_KEY = "change-me-change-me-change-me-change-me";

// [SÉCURITÉ : clé QR] Expose une règle isolée pour la validation et ses tests.
export function isQrKeyAllowed(key: string, nodeEnv: string): boolean {
  return nodeEnv !== "production" || key !== EXAMPLE_QR_KEY;
}

// [SÉCURITÉ : Fail-Fast] Valide toutes les variables d'environnement au démarrage.
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  // [REMÉDIATION - ÉTAPE 5] Le login conserve son plafond strict de 5 tentatives par 15 minutes.
  LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
  // [SÉCURITÉ : limiteurs auth] Les autres routes ont un plafond distinct et configurable.
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
  // [SÉCURITÉ : proxy de confiance] Aucun en-tête proxy n'est fiable par défaut.
  TRUST_PROXY: z.enum(["false", "loopback"]).default("false"),
  QR_SIGNING_KEY: z.string().min(32).refine(
    (key) => isQrKeyAllowed(key, process.env.NODE_ENV ?? "development"),
    { message: "QR_SIGNING_KEY: la valeur d'exemple est interdite en production" },
  ),
  JWT_SECRET: z.string().min(32),
  METRICS_TOKEN: z.string().min(32).optional(),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
}).refine((env) => env.NODE_ENV !== "production" || env.METRICS_TOKEN, {
  message: "METRICS_TOKEN est obligatoire en production",
  path: ["METRICS_TOKEN"],
});

// [SÉCURITÉ : Fail-Fast] Interrompt le démarrage si une variable obligatoire est invalide.
const env = schema.parse(process.env);

export const config = {
  nodeEnv: env.NODE_ENV,
  port: env.PORT,
  logLevel: env.LOG_LEVEL,
  corsOrigins: env.CORS_ORIGINS.split(",").map((origin) => origin.trim()).filter((origin) => origin && origin !== "*"),
  loginRateLimitWindowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
  loginRateLimitMax: env.LOGIN_RATE_LIMIT_MAX,
  authRateLimitWindowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  authRateLimitMax: env.AUTH_RATE_LIMIT_MAX,
  trustProxy: env.TRUST_PROXY === "loopback" ? "loopback" : false,
  qrSigningKey: env.QR_SIGNING_KEY,
  jwtSecret: env.JWT_SECRET,
  metricsToken: env.METRICS_TOKEN,
  rateLimitMax: env.RATE_LIMIT_MAX,
};
