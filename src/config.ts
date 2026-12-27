import { z } from "zod";
import * as fs from "node:fs";
import { isValidPemCertificateBundle } from "./pem-ca";

/** [SÉCURITÉ : clé QR] La valeur publique d'exemple est refusée en production. */
export const EXAMPLE_QR_KEY = "change-me-change-me-change-me-change-me";

// [SÉCURITÉ : clé QR] Expose une règle isolée pour la validation et ses tests.
export function isQrKeyAllowed(key: string, nodeEnv: string): boolean {
  return nodeEnv !== "production" || key !== EXAMPLE_QR_KEY;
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
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    CORS_ORIGINS: z.string().default("http://localhost:5173"),
    // [RÉMEDIATION - ÉTAPE 5] Le login conserve son plafond strict de 5 tentatives par 15 minutes.
    LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
    LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
    // [SÉCURITÉ : limiteurs auth] Les autres routes ont un plafond distinct et configurable.
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
    // [SÉCURITÉ : proxy de confiance] "false" (défaut) n'accorde aucune confiance ;
    // "loopback" limite au proxy local ; un entier ≥ 0 fixe le nombre de hops
    // (requis derrière l'ingress Azure du Rôle C).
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
  trustProxy: env.TRUST_PROXY,
  qrSigningKey: env.QR_SIGNING_KEY,
  jwtSecret: env.JWT_SECRET,
  databaseUrl: env.DATABASE_URL,
  databaseSsl: env.DATABASE_SSL,
  databaseSslCaFile: env.DATABASE_SSL_CA_FILE,
  metricsToken: env.METRICS_TOKEN,
  rateLimitMax: env.RATE_LIMIT_MAX,
};
