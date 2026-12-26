import { z } from "zod";
import { isIP } from "node:net";

/** [SÉCURITÉ : clé QR] La valeur publique d'exemple est refusée en production. */
export const EXAMPLE_QR_KEY = "change-me-change-me-change-me-change-me";

// [SÉCURITÉ : clé QR] Expose une règle isolée pour la validation et ses tests.
export function isQrKeyAllowed(key: string, nodeEnv: string): boolean {
  return nodeEnv !== "production" || key !== EXAMPLE_QR_KEY;
}

// [SÉCURITÉ : anti-SSRF] L'URL du fournisseur vient uniquement de la configuration serveur.
export function isSafeHyperswitchBaseUrl(value: string, nodeEnv: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  const hostname = url.hostname.toLowerCase();
  const unbracketedHost = hostname.replace(/^\[|\]$/g, "");
  const isLoopback = hostname === "localhost" || unbracketedHost === "127.0.0.1" || unbracketedHost === "::1";
  const isLocalMode = nodeEnv === "development" || nodeEnv === "test";
  const isIpLiteral = isIP(unbracketedHost) !== 0;

  if (url.username || url.password || url.search || url.hash || url.pathname !== "/") return false;
  if (url.protocol !== "https:" && !(isLocalMode && isLoopback && url.protocol === "http:")) return false;
  if (isLoopback && !isLocalMode) return false;
  if (isIpLiteral && !isLoopback) return false;
  if (hostname.endsWith(".local") || hostname.endsWith(".internal") || hostname.endsWith(".localhost")) return false;
  if (hostname === "metadata.google.internal" || hostname === "169.254.169.254") return false;
  return isLoopback ? isLocalMode : hostname.includes(".");
}

// [SÉCURITÉ : URL de retour] L'URL de retour est une valeur serveur, jamais fournie par la requête.
export function isSafePaymentsReturnUrl(value: string, nodeEnv: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  const hostname = url.hostname.toLowerCase();
  const unbracketedHost = hostname.replace(/^\[|\]$/g, "");
  const isLoopback = hostname === "localhost" || unbracketedHost === "127.0.0.1" || unbracketedHost === "::1";
  const isLocalMode = nodeEnv === "development" || nodeEnv === "test";
  const isIpLiteral = isIP(unbracketedHost) !== 0;

  if (url.username || url.password || url.hash) return false;
  if (url.protocol !== "https:" && !(isLocalMode && isLoopback && url.protocol === "http:")) return false;
  if (isLoopback && !isLocalMode) return false;
  if (isIpLiteral && !isLoopback) return false;
  if (hostname.endsWith(".local") || hostname.endsWith(".internal") || hostname.endsWith(".localhost")) return false;
  if (hostname === "metadata.google.internal" || hostname === "169.254.169.254") return false;
  return isLoopback ? isLocalMode : hostname.includes(".");
}

// [SÉCURITÉ : Fail-Fast] Valide toutes les variables d'environnement au démarrage.
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_PATH: z.string().min(1).default("cowork.sqlite"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  CORS_ORIGINS: z.string().default("http://localhost:5173").refine(
    (origins) => origins.split(",").every((origin) => {
      const trimmed = origin.trim();
      return trimmed.length > 0 && trimmed !== "*";
    }),
    { message: "CORS_ORIGINS doit contenir des origines explicites, sans wildcard" },
  ),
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
  PAYMENTS_MODE: z.enum(["disabled", "mock", "hyperswitch"]).default("disabled"),
  HYPERSWITCH_BASE_URL: z.string().optional(),
  HYPERSWITCH_API_KEY: z.string().min(1).optional(),
  HYPERSWITCH_WEBHOOK_SECRET: z.string().min(32).optional(),
  HYPERSWITCH_TIMEOUT_MS: z.coerce.number().int().min(100).max(10000).default(5000),
  PAYMENTS_RETURN_URL: z.string().optional(),
}).refine((env) => env.NODE_ENV !== "production" || env.METRICS_TOKEN, {
  message: "METRICS_TOKEN est obligatoire en production",
  path: ["METRICS_TOKEN"],
}).superRefine((env, ctx) => {
  if (env.NODE_ENV === "production" && env.PAYMENTS_MODE === "mock") {
    ctx.addIssue({ code: "custom", path: ["PAYMENTS_MODE"], message: "Le mode mock est interdit en production" });
  }
  if (env.PAYMENTS_MODE === "hyperswitch") {
    if (!env.HYPERSWITCH_BASE_URL || !isSafeHyperswitchBaseUrl(env.HYPERSWITCH_BASE_URL, env.NODE_ENV)) {
      ctx.addIssue({ code: "custom", path: ["HYPERSWITCH_BASE_URL"], message: "URL Hyperswitch absente ou non autorisée" });
    }
    if (!env.HYPERSWITCH_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["HYPERSWITCH_API_KEY"], message: "HYPERSWITCH_API_KEY est obligatoire" });
    }
    if (!env.HYPERSWITCH_WEBHOOK_SECRET) {
      ctx.addIssue({ code: "custom", path: ["HYPERSWITCH_WEBHOOK_SECRET"], message: "HYPERSWITCH_WEBHOOK_SECRET est obligatoire" });
    }
    if (!env.PAYMENTS_RETURN_URL || !isSafePaymentsReturnUrl(env.PAYMENTS_RETURN_URL, env.NODE_ENV)) {
      ctx.addIssue({ code: "custom", path: ["PAYMENTS_RETURN_URL"], message: "URL de retour absente ou non autorisée" });
    }
  }
});

// [SÉCURITÉ : Fail-Fast] Interrompt le démarrage si une variable obligatoire est invalide.
const env = schema.parse(process.env);

export const config = {
  nodeEnv: env.NODE_ENV,
  port: env.PORT,
  databasePath: env.DATABASE_PATH,
  logLevel: env.LOG_LEVEL,
  corsOrigins: env.CORS_ORIGINS.split(",").map((origin) => origin.trim()),
  loginRateLimitWindowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
  loginRateLimitMax: env.LOGIN_RATE_LIMIT_MAX,
  authRateLimitWindowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  authRateLimitMax: env.AUTH_RATE_LIMIT_MAX,
  trustProxy: env.TRUST_PROXY === "loopback" ? "loopback" : false,
  qrSigningKey: env.QR_SIGNING_KEY,
  jwtSecret: env.JWT_SECRET,
  metricsToken: env.METRICS_TOKEN,
  rateLimitMax: env.RATE_LIMIT_MAX,
  paymentsMode: env.PAYMENTS_MODE,
  hyperswitchBaseUrl: env.HYPERSWITCH_BASE_URL,
  hyperswitchApiKey: env.HYPERSWITCH_API_KEY,
  hyperswitchWebhookSecret: env.HYPERSWITCH_WEBHOOK_SECRET,
  hyperswitchTimeoutMs: env.HYPERSWITCH_TIMEOUT_MS,
  paymentsReturnUrl: env.PAYMENTS_RETURN_URL,
};
