import type { Request } from "express";
import type { Logger } from "pino";
import { logger } from "./logger";

export type AuthAuditEvent = "AUTH_FAILED" | "AUTH_SUCCESS" | "AUTH_RATE_LIMITED";

// [OBSERVABILITÉ : journal d'authentification] Liste blanche des champs d'audit sérialisés.
export function logAuthAudit(
  event: AuthAuditEvent,
  req: Request,
  userId: string | null,
  statusCode: number,
  reason: string,
  log: Logger = (req as Request & { log?: Logger }).log ?? logger,
): void {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  log.info(
    {
      timestamp: new Date().toISOString(),
      service: "cowork-api",
      event,
      ip,
      userId,
      method: req.method,
      // [OBSERVABILITÉ : chemin complet] Express route-mount avec baseUrl; le query string reste exclu.
      path: `${req.baseUrl}${req.path}`,
      statusCode,
      reason,
    },
    "auth_audit",
  );
}
