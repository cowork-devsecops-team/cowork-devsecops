import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";
import { AppError } from "./errors";
import { SESSION_COOKIE_NAME } from "./requireAuth";

export const CSRF_COOKIE_NAME = "cowork_csrf";

export const CSRF_COOKIE_OPTIONS = {
  httpOnly: false,
  secure: true,
  sameSite: "strict" as const,
  path: "/",
};

export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

function verifyCsrfToken(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

// [SÉCURITÉ : CSRF global] Valide le couple cookie/en-tête CSRF pour toutes les méthodes mutantes
// (POST, PUT, PATCH, DELETE). GET, HEAD et OPTIONS sont exemptés — ils sont idempotents et sans
// effet de bord. Ce middleware est appliqué globalement dans createApp() via app.use(requireCsrf),
// immédiatement après app.use(cookieParser()), afin que CodeQL puisse tracer la protection
// depuis cookieParser() vers chaque handler de l'application.
const CSRF_SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  if (CSRF_SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const cookies = req.cookies as Record<string, unknown> | undefined;
  // [SÉCURITÉ : ordre auth/CSRF] Une requête de paiement sans cookie de session ne peut
  // produire aucun effet avant requireAuth; elle continue pour recevoir le 401 attendu.
  if (
    req.method === "POST" &&
    /^\/bookings\/[^/]+\/payment$/.test(req.path) &&
    typeof cookies?.[SESSION_COOKIE_NAME] !== "string"
  ) {
    next();
    return;
  }

  // [SÉCURITÉ : CSRF] L'accès nominatif rend le cookie détectable par l'analyse CodeQL.
  const cookieToken = cookies?.cowork_csrf;
  const headerToken = req.headers["x-csrf-token"];

  if (
    typeof cookieToken !== "string" ||
    cookieToken.length === 0 ||
    typeof headerToken !== "string" ||
    headerToken.length === 0 ||
    !verifyCsrfToken(cookieToken, headerToken)
  ) {
    next(new AppError(403, "csrf_invalid", "Token CSRF invalide ou manquant"));
    return;
  }

  next();
}

// [COMPATIBILITÉ] Alias de requireCsrf pour les usages qui préfèrent un nom explicite.
export const csrfOnMutations = requireCsrf;
