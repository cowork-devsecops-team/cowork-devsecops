import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { AppError } from "./errors";

export type AuthRole = "user" | "manager";

export interface AuthRequest extends Request {
  userId?: string;
  userRole?: AuthRole;
}

interface AuthTokenPayload {
  sub?: unknown;
  role?: unknown;
}

function isAuthRole(value: unknown): value is AuthRole {
  return value === "user" || value === "manager";
}

export function requireAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    next(new AppError(401, "missing_token", "Token manquant"));
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    next(new AppError(401, "missing_token", "Token manquant"));
    return;
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
    if (typeof decoded !== "object" || decoded === null) {
      next(new AppError(401, "invalid_token", "Token invalide ou expiré"));
      return;
    }

    const { sub, role } = decoded as AuthTokenPayload;
    if (typeof sub !== "string" || !isAuthRole(role)) {
      next(new AppError(401, "invalid_token", "Token invalide ou expiré"));
      return;
    }

    req.userId = sub;
    req.userRole = role;
    next();
  } catch {
    next(new AppError(401, "invalid_token", "Token invalide ou expiré"));
  }
}