import { z } from "zod";
import * as fs from "node:fs";
import { isIP } from "node:net";
import { isValidPemCertificateBundle } from "./pem-ca";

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
  // [SÉCURITÉ : réseau Docker local] Autorise un nom de service Docker simple (ex: hyperswitch-server)
  // uniquement hors production afin que CoWork appelle Hyperswitch sur hyperswitch_router_net.
  const isDockerServiceHost = isLocalMode && !isIpLiteral && /^[a-z0-9-]+$/.test(hostname);

  if (url.username || url.password || url.search || url.hash || url.pathname !== "/") return false;
  if (url.protocol !== "https:" && !(isLocalMode && (isLoopback || isDockerServiceHost) && url.protocol === "http:")) {
    return false;
  }
  if ((isLoopback || isDockerServiceHost) && !isLocalMode) return false;
  if (isIpLiteral && !isLoopback) return false;
  if (hostname.endsWith(".local") || hostname.endsWith(".internal") || hostname.endsWith(".localhost")) return false;
  if (hostname === "metadata.google.internal" || hostname === "169.254.169.254") return false;
  return isLoopback || isDockerServiceHost ? isLocalMode : hostname.includes(".");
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

export function isValidPostgresUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      (parsed.protocol === "postgres:" || parsed.protocol === "postgresql:") &&
      parsed.hostname.length > 0
    );
  } catch {
    return false;
  }
}

export const FORBIDDEN_DB_URL_QUERY_KEYS = [
  "sslmode",
  "ssl",
  "sslcert",
  "sslkey",
  "sslrootcert",
  "sslnegotiation",
] as const;

export function forbiddenTlsQueryParam(url: string): string | null {
  try {
    const parsed = new URL(url);
    for (const key of FORBIDDEN_DB_URL_QUERY_KEYS) {
      if (parsed.searchParams.has(key)) return key;
    }
    return null;
  } catch {
    return null;
  }
}

export function isPemCertificateFile(path: string): boolean {
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin opérateur DATABASE_SSL_CA_FILE validé ; contenu jamais affiché.
    const content = fs.readFileSync(path, "utf8");
    return isValidPemCertificateBundle(content);
  } catch {
    return false;
  }
}

// [SÉCURITÉ : Fail-Fast] Valide toutes les variables d'environnement au démarrage.
const schema = z
  .object({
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
    // [RÉMEDIATION - ÉTAPE 5] Le login conserve son plafond strict de 5 tentatives par 15 minutes.
    LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
    LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
    // [SÉCURITÉ : limiteurs auth] Les autres routes ont un plafond distinct et configurable.
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
    // [SÉCURITÉ : proxy de confiance] "false" (défaut) n'accorde aucune confiance ;
    // "loopback" limite au proxy local ; un entier ≥ 0 fixe le nombre de hops.
    TRUST_PROXY: z
      .string()
      .refine(
        (v) => v === "false" || v === "loopback" || /^\d+$/.test(v),
        { message: "TRUST_PROXY doit être 'false', 'loopback' ou un entier positif ou nul" },
      )
      .default("false")
      .transform((v) =>
        v === "loopback" ? "loopback" : v === "false" ? false : Number.parseInt(v, 10),
      ),
    QR_SIGNING_KEY: z.string().min(32).refine(
      (key) => isQrKeyAllowed(key, process.env.NODE_ENV ?? "development"),
      { message: "QR_SIGNING_KEY: la valeur d'exemple est interdite en production" },
    ),
    JWT_SECRET: z.string().min(32),
    DATABASE_URL: z
      .string()
      .refine(isValidPostgresUrl, {
        message: "DATABASE_URL doit commencer par postgres:// ou postgresql://",
      })
      .refine((url) => forbiddenTlsQueryParam(url) === null, {
        message:
          "DATABASE_URL : parametre TLS interdit (sslmode/ssl/sslcert/sslkey/sslrootcert/sslnegotiation). " +
          "TLS se pilote uniquement via DATABASE_SSL et DATABASE_SSL_CA_FILE",
      })
      .optional(),
    DATABASE_SSL: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
    DATABASE_SSL_CA_FILE: z
      .string()
      .refine(isPemCertificateFile, {
        message:
          "DATABASE_SSL_CA_FILE : fichier introuvable, illisible ou sans certificat PEM",
      })
      .optional(),
    METRICS_TOKEN: z
      .string()
      .min(32, "METRICS_TOKEN doit faire au moins 32 caracteres")
      .optional(),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
    PAYMENTS_MODE: z.enum(["disabled", "mock", "hyperswitch"]).default("disabled"),
    HYPERSWITCH_BASE_URL: z.string().optional(),
    HYPERSWITCH_PUBLIC_API_URL: z.string().optional(),
    HYPERSWITCH_WEB_URL: z.string().optional(),
    HYPERSWITCH_API_KEY: z.string().min(1).optional(),
    HYPERSWITCH_PUBLISHABLE_KEY: z.string().min(1).optional(),
    HYPERSWITCH_PROFILE_ID: z.string().min(1).optional(),
    HYPERSWITCH_WEBHOOK_SECRET: z.string().min(32).optional(),
    HYPERSWITCH_TIMEOUT_MS: z.coerce.number().int().min(100).max(10000).default(5000),
    PAYMENTS_RETURN_URL: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.NODE_ENV === "production" && !val.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "DATABASE_URL est requise en production",
        path: ["DATABASE_URL"],
      });
    }

    if (val.NODE_ENV === "production" && !val.METRICS_TOKEN) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "METRICS_TOKEN est obligatoire en production",
        path: ["METRICS_TOKEN"],
      });
    }

    if (val.DATABASE_SSL && !val.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "DATABASE_SSL=true exige une DATABASE_URL",
        path: ["DATABASE_SSL"],
      });
    }

    if (val.DATABASE_SSL_CA_FILE && !val.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "DATABASE_SSL_CA_FILE exige une DATABASE_URL",
        path: ["DATABASE_SSL_CA_FILE"],
      });
    }

    if (val.DATABASE_SSL_CA_FILE && !val.DATABASE_SSL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "DATABASE_SSL_CA_FILE exige DATABASE_SSL=true",
        path: ["DATABASE_SSL_CA_FILE"],
      });
    }

    if (val.NODE_ENV === "production" && val.PAYMENTS_MODE === "mock") {
      ctx.addIssue({ code: "custom", path: ["PAYMENTS_MODE"], message: "Le mode mock est interdit en production" });
    }
    if (val.PAYMENTS_MODE === "hyperswitch") {
      // [SÉCURITÉ : paiements PostgreSQL fail-closed] Le mode réel ne démarre jamais sur mémoire/SQLite.
      if (!val.DATABASE_URL) {
        ctx.addIssue({ code: "custom", path: ["DATABASE_URL"], message: "DATABASE_URL est obligatoire avec PAYMENTS_MODE=hyperswitch" });
      }
      if (!val.HYPERSWITCH_BASE_URL || !isSafeHyperswitchBaseUrl(val.HYPERSWITCH_BASE_URL, val.NODE_ENV)) {
        ctx.addIssue({ code: "custom", path: ["HYPERSWITCH_BASE_URL"], message: "URL Hyperswitch absente ou non autorisée" });
      }
      if (!val.HYPERSWITCH_PUBLIC_API_URL || !isSafeHyperswitchBaseUrl(val.HYPERSWITCH_PUBLIC_API_URL, val.NODE_ENV)) {
        ctx.addIssue({ code: "custom", path: ["HYPERSWITCH_PUBLIC_API_URL"], message: "URL publique Hyperswitch absente ou non autorisée" });
      }
      if (!val.HYPERSWITCH_WEB_URL || !isSafeHyperswitchBaseUrl(val.HYPERSWITCH_WEB_URL, val.NODE_ENV)) {
        ctx.addIssue({ code: "custom", path: ["HYPERSWITCH_WEB_URL"], message: "URL du SDK web Hyperswitch absente ou non autorisée" });
      }
      if (!val.HYPERSWITCH_API_KEY) {
        ctx.addIssue({ code: "custom", path: ["HYPERSWITCH_API_KEY"], message: "HYPERSWITCH_API_KEY est obligatoire" });
      }
      if (!val.HYPERSWITCH_WEBHOOK_SECRET) {
        ctx.addIssue({ code: "custom", path: ["HYPERSWITCH_WEBHOOK_SECRET"], message: "HYPERSWITCH_WEBHOOK_SECRET est obligatoire" });
      }
      if (!val.HYPERSWITCH_PUBLISHABLE_KEY || !/^pk_(snd|live)_.+/.test(val.HYPERSWITCH_PUBLISHABLE_KEY)) {
        ctx.addIssue({ code: "custom", path: ["HYPERSWITCH_PUBLISHABLE_KEY"], message: "HYPERSWITCH_PUBLISHABLE_KEY pk_snd_/pk_live_ est obligatoire" });
      }
      if (!val.HYPERSWITCH_PROFILE_ID) {
        ctx.addIssue({ code: "custom", path: ["HYPERSWITCH_PROFILE_ID"], message: "HYPERSWITCH_PROFILE_ID est obligatoire" });
      }
      if (!val.PAYMENTS_RETURN_URL || !isSafePaymentsReturnUrl(val.PAYMENTS_RETURN_URL, val.NODE_ENV)) {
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
  trustProxy: env.TRUST_PROXY,
  qrSigningKey: env.QR_SIGNING_KEY,
  jwtSecret: env.JWT_SECRET,
  databaseUrl: env.DATABASE_URL,
  databaseSsl: env.DATABASE_SSL,
  databaseSslCaFile: env.DATABASE_SSL_CA_FILE,
  metricsToken: env.METRICS_TOKEN,
  rateLimitMax: env.RATE_LIMIT_MAX,
  paymentsMode: env.PAYMENTS_MODE,
  hyperswitchBaseUrl: env.HYPERSWITCH_BASE_URL,
  hyperswitchPublicApiUrl: env.HYPERSWITCH_PUBLIC_API_URL,
  hyperswitchWebUrl: env.HYPERSWITCH_WEB_URL,
  hyperswitchApiKey: env.HYPERSWITCH_API_KEY,
  hyperswitchPublishableKey: env.HYPERSWITCH_PUBLISHABLE_KEY,
  hyperswitchProfileId: env.HYPERSWITCH_PROFILE_ID,
  hyperswitchWebhookSecret: env.HYPERSWITCH_WEBHOOK_SECRET,
  hyperswitchTimeoutMs: env.HYPERSWITCH_TIMEOUT_MS,
  paymentsReturnUrl: env.PAYMENTS_RETURN_URL,
};
