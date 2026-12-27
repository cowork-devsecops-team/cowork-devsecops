import type { Request, RequestHandler, Response } from "express";
import { Router } from "express";
import { z } from "zod";
import rateLimit, { type RateLimitRequestHandler } from "express-rate-limit";
import { AppError } from "../middleware/errors";
import { config } from "../config";
import { signQr } from "../services/qr";
import { InMemoryBookingsRepository, type BookingsRepository } from "../repositories/bookings";
import { InMemorySpacesRepository, type SpacesRepository } from "../repositories/spaces";
import { bookingParams, createBookingBody, emptyBookingsQuery } from "../schemas/bookings";

/**
 * Point d'intégration du rôle A.
 * Fichier attendu : src/middleware/auth.ts, export `requireAuth`.
 * Contrat : répondre 401, ou appeler next() après avoir posé `req.userId`
 * (UUID de l'utilisateur authentifié). Ce module ne vérifie aucun jeton.
 */
export type RequireAuth = RequestHandler;

const userIdSchema = z.uuid();

function authenticationRequired(_req: Request, res: Response): void {
  res.status(401).json({ error: { code: "unauthorized", message: "Authentification requise" } });
}

function currentUserId(req: Request): string {
  const userId = (req as Request & { userId?: unknown }).userId;
  const parsed = userIdSchema.safeParse(userId);
  if (!parsed.success) {
    throw new AppError(401, "unauthorized", "Authentification requise");
  }
  return parsed.data;
}

export function createBookingsRouter(options: {
  bookings?: BookingsRepository;
  spaces?: SpacesRepository;
  requireAuth?: RequireAuth;
  rateLimit?: RateLimitRequestHandler;
} = {}) {
  const bookings = options.bookings ?? new InMemoryBookingsRepository();
  const spaces = options.spaces ?? new InMemorySpacesRepository();
  const requireAuth = options.requireAuth ?? authenticationRequired;

  // Créé ici pour que chaque instance du router ait son propre MemoryStore.
  const postRateLimit = options.rateLimit ?? rateLimit({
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

  router.get("/", requireAuth, async (req, res) => {
    const userId = currentUserId(req);
    emptyBookingsQuery.parse(req.query);
    const userBookings = await bookings.findByUserId(userId);
    res.json(userBookings);
  });

  router.post("/", postRateLimit, requireAuth, async (req, res) => {
    const userId = currentUserId(req);
    const body = createBookingBody.parse(req.body);
    const space = await spaces.findById(body.spaceId);
    if (!space) {
      throw new AppError(404, "not_found", "Ressource introuvable");
    }
    const booking = await bookings.create({
      space,
      userId,
      startsAt: new Date(body.startsAt),
      endsAt: new Date(body.endsAt),
    });
    if (!booking) {
      throw new AppError(409, "conflict", "Créneau indisponible");
    }
    res.status(201).json(booking);
  });

  router.get("/:bookingId", requireAuth, async (req, res) => {
    const userId = currentUserId(req);
    const { bookingId } = bookingParams.parse(req.params);
    const booking = await bookings.findById(bookingId);
    if (!booking || booking.userId !== userId) {
      throw new AppError(404, "not_found", "Ressource introuvable");
    }
    res.json(booking);
  });

  router.get("/:bookingId/qr", requireAuth, async (req, res) => {
    const userId = currentUserId(req);
    const { bookingId } = bookingParams.parse(req.params);
    const booking = await bookings.findById(bookingId);
    // 404 identique pour inexistant et pour reservation d'un autre utilisateur.
    if (!booking || booking.userId !== userId) {
      throw new AppError(404, "not_found", "Ressource introuvable");
    }
    if (booking.status !== "paid") {
      throw new AppError(402, "payment_required", "Paiement non confirme");
    }
    const token = signQr(
      {
        bid: booking.id,
        nbf: Math.floor(Date.parse(booking.startsAt) / 1000),
        exp: Math.floor(Date.parse(booking.endsAt) / 1000),
      },
      config.qrSigningKey,
    );
    res.json({ token, validFrom: booking.startsAt, validUntil: booking.endsAt });
  });

  return router;
}
