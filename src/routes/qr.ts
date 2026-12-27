import type { Request, Response } from "express";
import { Router } from "express";
import rateLimit, { type RateLimitRequestHandler } from "express-rate-limit";
import { config } from "../config";
import { InMemoryScanStore, verifyQr, type ScanStore } from "../services/qr";
import { RequireAuth } from "./bookings";
import { verifyQrBody } from "../schemas/qr";

/**
 * Point d'integration du role A :
 *  - requireAuth : pose req.userId, repond 401 sinon.
 *  - requireManager : verifie le role gestionnaire, repond 403 sinon.
 * Sans requireManager injecte, l'acces est REFUSE (fail-closed) :
 * aucun middleware permissif par defaut.
 */
function authenticationRequired(_req: Request, res: Response): void {
  res.status(401).json({ error: { code: "unauthorized", message: "Authentification requise" } });
}

function managerForbidden(_req: Request, res: Response): void {
  res.status(403).json({ error: { code: "forbidden", message: "Acces refuse" } });
}

export function createQrRouter(options: {
  scanStore?: ScanStore;
  requireAuth?: RequireAuth;
  requireManager?: RequireAuth;
  rateLimit?: RateLimitRequestHandler;
  nowSeconds?: () => number;
} = {}) {
  const scanStore = options.scanStore ?? new InMemoryScanStore();
  const requireAuth = options.requireAuth ?? authenticationRequired;
  const requireManager = options.requireManager ?? managerForbidden;
  const nowSeconds = options.nowSeconds ?? (() => Math.floor(Date.now() / 1000));

  // Créé ici pour que chaque instance du router ait son propre MemoryStore.
  const verifyRateLimit = options.rateLimit ?? rateLimit({
    windowMs: 60_000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: { code: "too_many_requests", message: "Trop de requêtes" },
      });
    },
  });

  const router = Router();

  router.post("/verify", verifyRateLimit, requireAuth, requireManager, async (req, res) => {
    const { token } = verifyQrBody.parse(req.body);
    const result = verifyQr(token, config.qrSigningKey, nowSeconds());
    if (!result.ok) {
      res.json({ valid: false, reason: result.reason });
      return;
    }
    // Anti-rejeu : marque le jeton uniquement apres validation
    // cryptographique et temporelle reussies.
    const firstUse = await scanStore.markUsed(result.payload.jti, result.payload.bid);
    if (!firstUse) {
      res.json({ valid: false, reason: "already_used" });
      return;
    }
    res.json({ valid: true, bookingId: result.payload.bid });
  });

  return router;
}
