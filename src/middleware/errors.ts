import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function notFound(_req: Request, res: Response): void {
  res.status(404).json({ error: { code: "not_found", message: "Ressource introuvable" } });
}

// Ne renvoie JAMAIS la stack trace au client.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({ error: { code: "validation_error", message: "Requete invalide" } });
    return;
  }
  // Erreur de parsing JSON émise par body-parser (express.json).
  // err.type === "entity.parse.failed" et err.status === 400.
  // Code unifie avec le correctif ZAP (regle 90022) : invalid_request.
  if (
    typeof err === "object" &&
    err !== null &&
    (err as Record<string, unknown>)["status"] === 400 &&
    (err as Record<string, unknown>)["type"] === "entity.parse.failed"
  ) {
    res.status(400).json({ error: { code: "invalid_request", message: "Requete invalide" } });
    return;
  }
  // Erreurs du CLIENT levees par express.json() : corps trop gros (413), etc.
  // Sans ce bloc, elles repondaient 500 (trouve par le scan ZAP, regle 90022).
  const status = (err as { status?: unknown } | null | undefined)?.status;
  if (typeof status === "number" && status >= 400 && status < 500) {
    const code = status === 413 ? "payload_too_large" : "invalid_request";
    const message = status === 413 ? "Requete trop volumineuse" : "Requete invalide";
    res.status(status).json({ error: { code, message } });
    return;
  }
  // Le logger de requetes (pino-http) lit res.err et ecrit UNE ligne "request_failed"
  // avec la stack trace, cote serveur uniquement. Le client ne recoit qu'un message generique.
  res.err = err instanceof Error ? err : new Error(String(err));
  res.status(500).json({ error: { code: "internal_error", message: "Erreur interne" } });
}
