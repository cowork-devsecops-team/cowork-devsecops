import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { Router, type Request, type RequestHandler, type Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/errors";
import { requireCsrf } from "../middleware/requireCsrf";
import type { BookingsRepository } from "../repositories/bookings";
import type { SqlitePaymentsRepository } from "../repositories/payments";
import { hyperswitchWebhook, idempotencyKey, paymentCreateBody, paymentParams } from "../schemas/payments";
import type { PaymentGateway } from "../services/hyperswitch";

function authenticationRequired(_req: Request, res: Response): void {
  res.status(401).json({ error: { code: "unauthorized", message: "Authentification requise" } });
}

function currentUserId(req: Request): string {
  const parsed = z.uuid().safeParse((req as Request & { userId?: unknown }).userId);
  if (!parsed.success) throw new AppError(401, "unauthorized", "Authentification requise");
  return parsed.data;
}

function publicPayment(payment: {
  id: string;
  bookingId: string;
  amountCents: number;
  currency: string;
  status: string;
  checkoutUrl: string | null;
}) {
  return {
    id: payment.id,
    bookingId: payment.bookingId,
    amountCents: payment.amountCents,
    currency: payment.currency,
    status: payment.status,
    checkoutUrl: payment.checkoutUrl,
  };
}

export function createBookingPaymentsRouter(options: {
  bookings: BookingsRepository;
  payments: SqlitePaymentsRepository;
  gateway: PaymentGateway;
  requireAuth?: RequestHandler;
  requireCsrf?: RequestHandler;
  returnUrl?: string;
}) {
  const router = Router();
  const requireAuth = options.requireAuth ?? authenticationRequired;
  const csrfGuard = options.requireCsrf ?? requireCsrf;

  router.post("/:bookingId/payment", requireAuth, csrfGuard, async (req, res) => {
    const userId = currentUserId(req);
    const { bookingId } = paymentParams.parse(req.params);
    paymentCreateBody.parse(req.body ?? {});
    const parsedKey = idempotencyKey.safeParse(req.get("Idempotency-Key"));
    if (!parsedKey.success) {
      throw new AppError(400, "validation_error", "En-tête Idempotency-Key invalide");
    }
    const booking = await options.bookings.findById(bookingId);
    if (!booking || booking.userId !== userId) {
      throw new AppError(404, "not_found", "Ressource introuvable");
    }
    if (booking.status !== "pending") {
      throw new AppError(409, "payment_conflict", "La réservation ne peut pas être payée");
    }
    if (!options.gateway.available) {
      throw new AppError(503, "payments_disabled", "Le paiement n'est pas configuré");
    }

    const idempotencyKeyHash = createHash("sha256")
      .update(`${booking.id}\0${parsedKey.data}`)
      .digest("hex");
    const reserved = options.payments.reserve({
      bookingId: booking.id,
      userId,
      idempotencyKeyHash,
      amountCents: booking.priceCents,
      currency: booking.currency,
    });
    if (reserved.conflict) {
      throw new AppError(409, "idempotency_conflict", "La clé d'idempotence a déjà été utilisée");
    }

    let payment = reserved.payment;
    if (payment.status === "pending" && !payment.checkoutUrl) {
      const providerResult = await options.gateway.createPaymentLink({
        paymentId: payment.providerPaymentId,
        amountCents: payment.amountCents,
        currency: payment.currency,
        returnUrl: options.returnUrl,
      });
      if (providerResult.paymentId !== payment.providerPaymentId) {
        throw new AppError(502, "payment_provider_invalid_response", "Réponse invalide du fournisseur de paiement");
      }
      if (providerResult.checkoutUrl) {
        const saved = options.payments.setCheckoutUrl(payment.id, providerResult.checkoutUrl);
        if (!saved) {
          throw new AppError(502, "payment_provider_invalid_response", "Réponse invalide du fournisseur de paiement");
        }
        payment = saved;
      }
    }

    res.status(200).json(publicPayment(payment));
  });

  router.get("/:bookingId/payment", requireAuth, async (req, res) => {
    const userId = currentUserId(req);
    const { bookingId } = paymentParams.parse(req.params);
    const booking = await options.bookings.findById(bookingId);
    if (!booking || booking.userId !== userId) {
      throw new AppError(404, "not_found", "Ressource introuvable");
    }
    const payment = options.payments.findLatestByBookingId(bookingId);
    if (!payment) throw new AppError(404, "not_found", "Ressource introuvable");
    res.status(200).json(publicPayment(payment));
  });

  return router;
}

// [SÉCURITÉ : signature] Le HMAC est calculé sur les octets reçus avant toute désérialisation JSON.
export function verifyHyperswitchWebhookSignature(
  rawBody: Buffer,
  signature: string | undefined,
  secret: string | undefined,
): boolean {
  if (!secret || !signature || !/^[0-9a-fA-F]{128}$/.test(signature)) return false;
  const expected = createHmac("sha512", secret).update(rawBody).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function createPaymentWebhookRouter(options: {
  payments: SqlitePaymentsRepository;
  webhookSecret?: string;
}) {
  const router = Router();

  router.post("/", (req, res) => {
    if (!Buffer.isBuffer(req.body)) {
      throw new AppError(400, "invalid_request", "Corps webhook invalide");
    }
    if (!verifyHyperswitchWebhookSignature(
      req.body,
      req.get("X-Webhook-Signature-512"),
      options.webhookSecret,
    )) {
      throw new AppError(401, "webhook_unauthorized", "Signature webhook invalide");
    }

    let payload: unknown;
    try {
      payload = JSON.parse(req.body.toString("utf8")) as unknown;
    } catch {
      throw new AppError(400, "invalid_request", "Corps webhook invalide");
    }
    const parsed = hyperswitchWebhook.safeParse(payload);
    if (!parsed.success) throw new AppError(400, "validation_error", "Événement webhook invalide");

    const status = parsed.data.event_type === "payment_succeeded" ? "succeeded" : "failed";
    const result = options.payments.applyWebhook(
      parsed.data.event_id,
      parsed.data.content.object.payment_id,
      status,
    );
    if (result === "not_found") throw new AppError(404, "not_found", "Paiement introuvable");
    if (result === "invalid_transition") {
      throw new AppError(409, "payment_transition_invalid", "Transition de paiement invalide");
    }
    res.status(200).json({ received: true });
  });

  return router;
}
