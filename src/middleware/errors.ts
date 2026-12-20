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
  // Le logger de requetes (pino-http) lit res.err et ecrit UNE ligne "request_failed"
  // avec la stack trace, cote serveur uniquement. Le client ne recoit qu'un message generique.
  res.err = err instanceof Error ? err : new Error(String(err));
  res.status(500).json({ error: { code: "internal_error", message: "Erreur interne" } });
}
