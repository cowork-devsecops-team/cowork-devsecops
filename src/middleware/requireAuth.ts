import type { Request, Response, NextFunction, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { AppError } from "./errors";
import type { UsersRepository } from "../repositories/users";

export type AuthRole = "user" | "manager";

export interface AuthRequest extends Request {
  userId?: string;
  userRole?: AuthRole;
}

interface AuthTokenPayload {
  sub?: unknown;
  role?: unknown;
}

export const SESSION_COOKIE_NAME = "cowork_session";

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "strict" as const,
  path: "/",
};

function isAuthRole(value: unknown): value is AuthRole {
  return value === "user" || value === "manager";
}

/**
 * Fabrique du middleware d'authentification.
 *
 * Le rôle est relu en base à chaque requête (le store utilisateur fait foi
 * sur les claims JWT) via UsersRepository — PostgreSQL en production,
 * adaptateur SQLite pour les tests. La vérification devient asynchrone :
 * une panne du store remonte en erreur 500 (next(err)), jamais en 401.
 */
export function createRequireAuth(users: UsersRepository): RequestHandler {
  return async (req: AuthRequest, _res: Response, next: NextFunction): Promise<void> => {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const rawToken = cookies?.[SESSION_COOKIE_NAME];

    if (typeof rawToken !== "string" || rawToken.length === 0) {
      next(new AppError(401, "missing_token", "Session manquante"));
      return;
    }

    let decoded: string | jwt.JwtPayload;
    try {
      decoded = jwt.verify(rawToken, config.jwtSecret, { algorithms: ["HS256"] });
    } catch {
      next(new AppError(401, "invalid_token", "Session invalide ou expirée"));
      return;
    }

    if (typeof decoded !== "object" || decoded === null) {
      next(new AppError(401, "invalid_token", "Session invalide ou expirée"));
      return;
    }

    const { sub, role } = decoded as AuthTokenPayload;
    if (typeof sub !== "string" || !isAuthRole(role)) {
      next(new AppError(401, "invalid_token", "Session invalide ou expirée"));
      return;
    }

    // Le store utilisateur fait foi sur les claims JWT. Une panne de la base
    // remonte en erreur interne (500) via next(err) — jamais déguisée en 401.
    const user = await users.findById(sub);
    if (!user || !isAuthRole(user.role)) {
      next(new AppError(401, "invalid_token", "Session invalide ou expirée"));
      return;
    }

    req.userId = sub;
    req.userRole = user.role;
    next();
  };
}
