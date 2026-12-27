import type { Response, NextFunction } from "express";
import type { AuthRequest, AuthRole } from "./requireAuth";
import { AppError } from "./errors";

// [REMÉDIATION - ÉTAPE 4] Vérifie les autorisations depuis le rôle attaché par requireAuth.
export function requireRole(...allowedRoles: AuthRole[]) {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.userId || !req.userRole) {
      next(new AppError(401, "missing_token", "Session manquante"));
      return;
    }

    if (!allowedRoles.includes(req.userRole)) {
      next(new AppError(403, "forbidden", "Accès interdit"));
      return;
    }

    next();
  };
}
