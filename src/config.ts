import { z } from "zod";

// [SÉCURITÉ : Fail-Fast] Valide toutes les variables d'environnement dès le démarrage
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  // [CORRECTIF TS2339] Restaure la variable LOG_LEVEL attendue par src/logger.ts
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  // [SÉCURITÉ : CORS - ÉTAPE 3] Origine exacte du front React autorisée à envoyer les cookies (credentials: true)
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  // [SÉCURITÉ : Secret fort] Exige une clé QR d'au moins 32 caractères (jamais codée en dur)
  QR_SIGNING_KEY: z.string().min(32, {
    error: "QR_SIGNING_KEY doit faire au moins 32 caracteres",
  }),
  // [REMÉDIATION - ÉTAPE 1] Exige un secret JWT d'au moins 32 caractères sans aucun fallback en dur
  JWT_SECRET: z.string().min(32, {
    error: "JWT_SECRET doit faire au moins 32 caracteres",
  }),
});
/** Valeur d'exemple connue publiquement : refusée en production. */
export const EXAMPLE_QR_KEY = "change-me-change-me-change-me-change-me";

/**
 * Retourne true si la clé est acceptable dans l'environnement donné.
 * Exportée pour être testée directement sans passer par le cache de module.
 *
 * Règles :
 *  - En production, la valeur d'exemple publique est refusée.
 *  - En development ou test, cette règle ne s'applique pas.
 *  - La longueur minimale de 32 caractères est vérifiée séparément par .min().
 */
export function isQrKeyAllowed(key: string, nodeEnv: string): boolean {
  if (nodeEnv === "production" && key === EXAMPLE_QR_KEY) {
    return false;
  }
  return true;
}

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),
    CORS_ORIGINS: z.string().default("http://localhost:5173"),
    QR_SIGNING_KEY: z
      .string()
      .min(32, "QR_SIGNING_KEY doit faire au moins 32 caracteres")
      .refine(
        (key) => isQrKeyAllowed(key, process.env.NODE_ENV ?? "development"),
        { message: "QR_SIGNING_KEY: la valeur d'exemple est interdite en production" },
      ),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
    METRICS_TOKEN: z.string().min(32, "METRICS_TOKEN doit faire au moins 32 caracteres").optional(),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  })
  // En production, /metrics ne doit jamais etre ouvert a tous.
  .refine((e) => e.NODE_ENV !== "production" || e.METRICS_TOKEN, {
    message: "METRICS_TOKEN est obligatoire en production",
    path: ["METRICS_TOKEN"],
  });

// [SÉCURITÉ : Fail-Fast] Arrête immédiatement le serveur si une variable obligatoire est invalide
const env = schema.parse(process.env);

export const config = {
  nodeEnv: env.NODE_ENV,
  port: env.PORT,
  // [CORRECTIF TS2339] Expose config.logLevel pour src/logger.ts
  logLevel: env.LOG_LEVEL,
  // [SÉCURITÉ : CORS - ÉTAPE 3] Exclut "*" car un wildcard est interdit avec credentials: true
  corsOrigins: env.CORS_ORIGINS.split(",")
    .map((o) => o.trim())
    .filter((o) => o && o !== "*"),
  qrSigningKey: env.QR_SIGNING_KEY,
  jwtSecret: env.JWT_SECRET,
};
  metricsToken: env.METRICS_TOKEN,
  rateLimitMax: env.RATE_LIMIT_MAX,
};
