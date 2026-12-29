import pino, { type DestinationStream, type Logger, type LoggerOptions } from "pino";
import { config } from "./config";

// Logger JSON de l'API CoWork (role D). Conventions : docs/conventions-logs.md
// Une ligne JSON par evenement, ecrite sur la sortie standard : Loki la ramasse telle quelle.

// Ces champs sont TOUJOURS remplaces par "[MASQUE]", meme si quelqu'un les logge par erreur.
export const REDACT_PATHS = [
  "password",
  "*.password",
  "cookie",
  "*.cookie",
  "csrf",
  "*.csrf",
  "jwtSecret",
  "*.jwtSecret",
  "qrSigningKey",
  "*.qrSigningKey",
  "apiKey",
  "*.apiKey",
  "api_key",
  "*.api_key",
  '["api-key"]',
  "clientSecret",
  "*.clientSecret",
  "client_secret",
  "*.client_secret",
  "webhookSecret",
  "*.webhookSecret",
  "payment_response_hash_key",
  "*.payment_response_hash_key",
  "checkoutUrl",
  "*.checkoutUrl",
  "checkout_url",
  "*.checkout_url",
  "payment_link",
  "*.payment_link",
  "authorization",
  "*.authorization",
  "token",
  "*.token",
  "accessToken",
  "*.accessToken",
  "refreshToken",
  "*.refreshToken",
  "qrToken",
  "*.qrToken",
  "secret",
  "*.secret",
  "cardNumber",
  "*.cardNumber",
  "card_number",
  "*.card_number",
  "card_cvc",
  "*.card_cvc",
  "pan",
  "*.pan",
  "cvv",
  "*.cvv",
  "cvc",
  "*.cvc",
  "req.headers.authorization",
  'req.headers["api-key"]',
  'req.headers["x-webhook-signature-512"]',
  "req.headers.cookie",
  'res.headers["set-cookie"]',
];

export const REDACT_CENSOR = "[MASQUE]";

function defaultLevel(): string {
  if (config.logLevel) return config.logLevel;
  return config.nodeEnv === "test" ? "silent" : "info";
}

/** Cree un logger. Le parametre `destination` sert aux tests (capturer les lignes). */
export function createLogger(destination?: DestinationStream, level: string = defaultLevel()): Logger {
  const options: LoggerOptions = {
    level,
    base: { service: "cowork-api", env: config.nodeEnv },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: { level: (label) => ({ level: label }) },
    redact: { paths: REDACT_PATHS, censor: REDACT_CENSOR },
  };
  return destination ? pino(options, destination) : pino(options);
}

export const logger = createLogger();

// Evenements d'audit : ce que la detection d'usages anormaux (role D) va surveiller.
// A et B les emettent dans leurs routes avec audit("...", {...}, req.log).
export type AuditEvent =
  | "auth.register"
  | "auth.login.success"
  | "auth.login.failure"
  | "auth.refresh"
  | "auth.refresh.reuse"
  | "booking.created"
  | "booking.cancelled"
  | "payment.confirmed"
  | "payment.failed"
  | "qr.issued"
  | "qr.accepted"
  | "qr.rejected";

export interface AuditFields {
  userId?: string;
  bookingId?: string;
  spaceId?: string;
  reason?: string;
  [key: string]: unknown;
}

export function audit(event: AuditEvent, fields: AuditFields = {}, log: Logger = logger): void {
  // type et event sont ecrits en dernier : un champ passe en parametre ne peut pas les remplacer.
  log.info({ ...fields, type: "audit", event }, event);
}
