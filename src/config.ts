import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  QR_SIGNING_KEY: z.string().min(32, { error: "QR_SIGNING_KEY doit faire au moins 32 caracteres" }),
  JWT_SECRET: z.string().min(32, { error: "JWT_SECRET doit faire au moins 32 caracteres" }),
});
  QR_SIGNING_KEY: z.string().min(32, "QR_SIGNING_KEY doit faire au moins 32 caracteres"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
  METRICS_TOKEN: z.string().min(32, "METRICS_TOKEN doit faire au moins 32 caracteres").optional(),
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
  jwtSecret: env.JWT_SECRET,
  logLevel: env.LOG_LEVEL,
  metricsToken: env.METRICS_TOKEN,
};
