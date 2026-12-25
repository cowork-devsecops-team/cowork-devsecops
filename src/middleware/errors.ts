import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";

// [CONTRAT API] Classe d'erreur métier contrôlée utilisée par les routes et middlewares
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

// [CONTRAT API] Capture toute route inexistante avant le gestionnaire d'erreurs global
export function notFound(_req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: "not_found",
      message: "Route introuvable",
    },
  });
}

// [SÉCURITÉ : Gestion centralisée] Express reconnaît un middleware d'erreur grâce à ses 4 paramètres
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  // [STABILITÉ] Si les en-têtes HTTP ont déjà été envoyés, délègue à Express
  if (res.headersSent) {
    next(err);
    return;
  }

  // [FIX : transmettre l'exception originale au logger HTTP sans modifier la réponse publique]
  if (err instanceof Error) {
    (res as Response & { err?: Error }).err = err;
  }

  // [CONTRAT API] Renvoie les erreurs métier attendues (401, 403, 404, 409...)
  if (err instanceof AppError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  // [REMÉDIATION - ÉTAPE 2 : Validation serveur] Convertit les erreurs Zod v4 en HTTP 400 générique
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "validation_error",
        message: "Requete invalide",
      },
    });
    return;
  }

  // [SÉCURITÉ : JSON malformé] Gère les corps JSON invalides rejetés par express.json()
  if (err instanceof SyntaxError && "status" in err && err.status === 400) {
    res.status(400).json({
      error: {
        code: "invalid_json",
        message: "Requete invalide",
      },
    });
    return;
  }

  // [SÉCURITÉ : Anti-fuite d'informations] Log serveur minimal sans renvoyer la stack trace au client
  if (process.env.NODE_ENV !== "test") {
    const detail = err instanceof Error ? `${err.name}: ${err.message}` : "Unknown error";
    console.error(`[internal_error] ${detail}`);
  }

  res.status(500).json({
    error: {
      code: "internal_error",
      message: "Erreur interne du serveur",
    },
  });
}
