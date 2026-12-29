import { Router, type Request, type RequestHandler, type Response } from "express";
import rateLimit, { type RateLimitRequestHandler } from "express-rate-limit";
import { z } from "zod";
import { config } from "../config";
import { AppError } from "../middleware/errors";
import type { BookingsRepository } from "../repositories/bookings";
import { bookingParams } from "../schemas/bookings";
import { verifyQrBody } from "../schemas/qr";
import { InMemoryScanStore, signQr, verifyQr, type ScanStore } from "../services/qr";

function authenticationRequired(_req: Request, res: Response): void {
  res.status(401).json({ error: { code: "unauthorized", message: "Authentification requise" } });
}

function managerForbidden(_req: Request, res: Response): void {
  res.status(403).json({ error: { code: "forbidden", message: "Acces refuse" } });
}

function currentUserId(req: Request): string {
  const parsed = z.uuid().safeParse((req as Request & { userId?: unknown }).userId);
  if (!parsed.success) throw new AppError(401, "unauthorized", "Authentification requise");
  return parsed.data;
}

// [SÉCURITÉ : QR après paiement] Le jeton n'est délivré qu'au propriétaire d'une réservation payée.
export function createBookingQrRouter(options: {
  bookings: BookingsRepository;
  requireAuth?: RequestHandler;
}) {
  const router = Router();
  const requireAuth = options.requireAuth ?? authenticationRequired;

  router.get("/:bookingId/qr", requireAuth, async (req, res) => {
    const userId = currentUserId(req);
    const { bookingId } = bookingParams.parse(req.params);
    const booking = await options.bookings.findById(bookingId);
    if (!booking || booking.userId !== userId) {
      throw new AppError(404, "not_found", "Ressource introuvable");
    }
    if (booking.status !== "paid") {
      throw new AppError(402, "payment_required", "Paiement non confirmé");
    }

    const validFrom = Math.floor(Date.parse(booking.startsAt) / 1000);
    const validUntil = Math.floor(Date.parse(booking.endsAt) / 1000);
    const token = signQr({ bid: booking.id, nbf: validFrom, exp: validUntil }, config.qrSigningKey);
    res.status(200).json({ token, validFrom: booking.startsAt, validUntil: booking.endsAt });
  });

  return router;
}

export function createQrRouter(options: {
  scanStore?: ScanStore;
  requireAuth?: RequestHandler;
  requireManager?: RequestHandler;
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
    // Anti-rejeu : marque le jeton uniquement après validation
    // cryptographique et temporelle réussies.
    const firstUse = await scanStore.markUsed(result.payload.jti, result.payload.bid);
    if (!firstUse) {
      res.json({ valid: false, reason: "already_used" });
      return;
    }
    res.json({ valid: true, bookingId: result.payload.bid });
  });

  return router;
}