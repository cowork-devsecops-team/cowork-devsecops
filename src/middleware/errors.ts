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
  if (
    typeof err === "object" &&
    err !== null &&
    (err as Record<string, unknown>)["status"] === 400 &&
    (err as Record<string, unknown>)["type"] === "entity.parse.failed"
  ) {
    res.status(400).json({ error: { code: "validation_error", message: "Requete invalide" } });
    return;
  }

  // Le logger pino-http utilise res.err pour journaliser l'erreur côté serveur.
  // Le client ne reçoit jamais la stack trace.
  res.err = err instanceof Error ? err : new Error(String(err));
  res.status(500).json({ error: { code: "internal_error", message: "Erreur interne" } });
}
