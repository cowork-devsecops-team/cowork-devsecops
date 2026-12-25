import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { AppError } from "./errors";
import { db } from "../db";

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

export function requireAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const rawToken = cookies?.[SESSION_COOKIE_NAME];

  if (typeof rawToken !== "string" || rawToken.length === 0) {
    next(new AppError(401, "missing_token", "Session manquante"));
    return;
  }

  try {
    const decoded = jwt.verify(rawToken, config.jwtSecret, { algorithms: ["HS256"] });
    if (typeof decoded !== "object" || decoded === null) {
      next(new AppError(401, "invalid_token", "Session invalide ou expirée"));
      return;
    }

    const { sub, role } = decoded as AuthTokenPayload;
    if (typeof sub !== "string" || !isAuthRole(role)) {
      next(new AppError(401, "invalid_token", "Session invalide ou expirée"));
      return;
    }

    // [REMÉDIATION - ÉTAPE 4] Le compte et son rôle en SQLite priment sur les claims du JWT.
    const user = db.prepare("SELECT role FROM users WHERE id = ?").get(sub) as
      | { role: unknown }
      | undefined;
    if (!user || !isAuthRole(user.role)) {
      next(new AppError(401, "invalid_token", "Session invalide ou expirée"));
      return;
    }

    req.userId = sub;
    req.userRole = user.role;
    next();
  } catch {
    next(new AppError(401, "invalid_token", "Session invalide ou expirée"));
  }
}
