import { z } from "zod";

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

const env = schema.parse(process.env);

export const config = {
  nodeEnv: env.NODE_ENV,
  port: env.PORT,
  corsOrigins: env.CORS_ORIGINS.split(",").map((o) => o.trim()).filter((o) => o && o !== "*"),
  qrSigningKey: env.QR_SIGNING_KEY,
  logLevel: env.LOG_LEVEL,
  metricsToken: env.METRICS_TOKEN,
  rateLimitMax: env.RATE_LIMIT_MAX,
};
