import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";
import { AppError } from "./errors";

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

function tokensMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const cookieToken = cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.headers["x-csrf-token"];

  if (
    typeof cookieToken !== "string" ||
    cookieToken.length === 0 ||
    typeof headerToken !== "string" ||
    headerToken.length === 0 ||
    !tokensMatch(cookieToken, headerToken)
  ) {
    next(new AppError(403, "csrf_invalid", "Token CSRF invalide ou manquant"));
    return;
  }

  next();
}