import { Router, type Request, type RequestHandler, type Response } from "express";
import { z } from "zod";
import { config } from "../config";
import { AppError } from "../middleware/errors";
import { requireRole } from "../middleware/requireRole";
import type { BookingsRepository } from "../repositories/bookings";
import { bookingParams } from "../schemas/bookings";
import { verifyQr, signQr, type ScanStore } from "../services/qr";

function authenticationRequired(_req: Request, res: Response): void {
  res.status(401).json({ error: { code: "unauthorized", message: "Authentification requise" } });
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

// [SÉCURITÉ : contrôle d'accès QR] Seul un manager authentifié peut vérifier et consommer un jeton.
export function createQrVerificationRouter(options: {
  bookings: BookingsRepository;
  scans: ScanStore;
  requireAuth?: RequestHandler;
}) {
  const router = Router();
  const requireAuth = options.requireAuth ?? authenticationRequired;

  router.post("/verify", requireAuth, requireRole("manager"), async (req, res) => {
    const body = z.strictObject({ token: z.string().min(1).max(4096) }).parse(req.body ?? {});
    const result = verifyQr(body.token, config.qrSigningKey);
    if (!result.ok) {
      res.status(200).json({ valid: false, reason: result.reason });
      return;
    }

    const booking = await options.bookings.findById(result.payload.bid);
    if (!booking || booking.status !== "paid") {
      res.status(200).json({ valid: false, reason: "malformed" });
      return;
    }
    if (!(await options.scans.markUsed(result.payload.jti))) {
      res.status(200).json({ valid: false, reason: "already_used" });
      return;
    }
    res.status(200).json({ valid: true, bookingId: booking.id });
  });

  return router;
}
