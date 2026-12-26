import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";

// [CONTRAT API] Erreur métier contrôlée utilisée par les routes et middlewares.
export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

// [CONTRAT API] Capture les routes inexistantes avant le gestionnaire global.
export function notFound(_req: Request, res: Response): void {
  res.status(404).json({ error: { code: "not_found", message: "Route introuvable" } });
}

// [SÉCURITÉ : gestion centralisée] Traduit les erreurs en réponses sans exposer de détails internes.
export function errorHandler(err: unknown, _req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  // [OBSERVABILITÉ : erreur HTTP] Le logger garde la cause uniquement côté serveur.
  if (err instanceof Error) {
    (res as Response & { err?: Error }).err = err;
  }

  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({ error: { code: "validation_error", message: "Requete invalide" } });
    return;
  }

  // [SÉCURITÉ : JSON malformé] Body-parser et les limites de taille restent des erreurs client 4xx.
  if (typeof err === "object" && err !== null) {
    const details = err as { status?: unknown; type?: unknown };
    if (details.status === 400 && (err instanceof SyntaxError || details.type === "entity.parse.failed")) {
      res.status(400).json({ error: { code: "invalid_request", message: "Requete invalide" } });
      return;
    }
    if (typeof details.status === "number" && details.status >= 400 && details.status < 500) {
      const status = details.status;
      const code = status === 413 ? "payload_too_large" : "invalid_request";
      const message = status === 413 ? "Requete trop volumineuse" : "Requete invalide";
      res.status(status).json({ error: { code, message } });
      return;
    }
  }

  // [SÉCURITÉ : anti-fuite] Le détail serveur n'est jamais renvoyé au client.
  if (process.env.NODE_ENV !== "test") {
    const detail = err instanceof Error ? `${err.name}: ${err.message}` : "Unknown error";
    console.error(`[internal_error] ${detail}`);
  }
  res.status(500).json({ error: { code: "internal_error", message: "Erreur interne du serveur" } });
}
