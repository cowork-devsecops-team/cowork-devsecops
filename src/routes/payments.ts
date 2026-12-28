import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { Router, type Request, type RequestHandler, type Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/errors";
import { requireCsrf } from "../middleware/requireCsrf";
import type { BookingsRepository } from "../repositories/bookings";
import type { PaymentRecord, PaymentsRepository } from "../repositories/payments";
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

function normalizeOriginUrl(value?: string): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

// [SÉCURITÉ : projection publique] Ne renvoie jamais de clé secrète ni de données bancaires.
// clientSecret et publishableKey (pk_...) sont limités au propriétaire pour le SDK web iframe (9050).
function publicPayment(
  payment: PaymentRecord,
  sdk?: { clientSecret?: string | null; publishableKey?: string; webUrl?: string; sandboxMode?: boolean },
) {
  const sdkOrigin = normalizeOriginUrl(sdk?.webUrl);
  return {
    id: payment.id,
    bookingId: payment.bookingId,
    paymentId: payment.providerRef,
    amountCents: payment.amountCents,
    currency: payment.currency,
    status: payment.status,
    checkoutUrl: payment.checkoutUrl,
    ...(sdk?.clientSecret ? { clientSecret: sdk.clientSecret } : {}),
    ...(sdk?.publishableKey ? { publishableKey: sdk.publishableKey } : {}),
    ...(sdkOrigin ? { sdkUrl: `${sdkOrigin}/HyperLoader.js` } : {}),
    ...(sdk?.sandboxMode !== undefined ? { sandboxMode: sdk.sandboxMode } : {}),
  };
}

export function createBookingPaymentsRouter(options: {
  bookings: BookingsRepository;
  payments: PaymentsRepository;
  gateway: PaymentGateway;
  requireAuth?: RequestHandler;
  requireCsrf?: RequestHandler;
  returnUrl?: string;
  publishableKey?: string;
  hyperswitchWebUrl?: string;
  sandboxMode?: boolean;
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
    const reserved = await options.payments.reserve({
      bookingId: booking.id,
      userId,
      idempotencyKeyHash,
      amountCents: booking.priceCents,
      currency: booking.currency,
    });
    if (reserved.kind === "not_found") {
      throw new AppError(404, "not_found", "Ressource introuvable");
    }
    if (reserved.kind === "conflict") {
      throw new AppError(409, "idempotency_conflict", "La clé d'idempotence ou un paiement en attente existe déjà");
    }
    // [FIX : narrowing TS strict] reserved est ici garanti created ou existing.
    if (reserved.kind !== "created" && reserved.kind !== "existing") {
      throw new AppError(409, "payment_conflict", "La réservation ne peut pas être payée");
    }

    let payment = reserved.payment;
    let clientSecret: string | null = null;
    if (payment.status === "pending" && !payment.providerRef) {
      const providerPaymentId = payment.id.replaceAll("-", "");
      const providerResult = await options.gateway.createPaymentSession({
        paymentId: providerPaymentId,
        bookingId: booking.id,
        amountCents: payment.amountCents,
        currency: payment.currency,
        returnUrl: options.returnUrl,
      });
      if (providerResult.paymentId !== providerPaymentId) {
        throw new AppError(502, "payment_provider_invalid_response", "Réponse invalide du fournisseur de paiement");
      }
      clientSecret = providerResult.clientSecret;
      const saved = await options.payments.setCheckoutSession(
        payment.id,
        providerResult.paymentId,
        providerResult.checkoutUrl,
      );
      if (!saved) {
        throw new AppError(502, "payment_provider_invalid_response", "Réponse invalide du fournisseur de paiement");
      }
      payment = saved;
    }

    res.status(200).json(publicPayment(payment, {
      clientSecret,
      publishableKey: options.publishableKey,
      webUrl: options.hyperswitchWebUrl,
      sandboxMode: options.sandboxMode,
    }));
  });

  router.get("/:bookingId/payment", requireAuth, async (req, res) => {
    const userId = currentUserId(req);
    const { bookingId } = paymentParams.parse(req.params);
    let payment = await options.payments.findForOwner(bookingId, userId);
    if (!payment) throw new AppError(404, "not_found", "Ressource introuvable");

    // [SÉCURITÉ : revérification serveur] Ne valide jamais une réservation sur le seul return_url client.
    // Quand ?sync=true, le serveur interroge GET /payments/{payment_id} côté Hyperswitch.
    if (req.query.sync === "true" && payment.status === "pending" && payment.providerRef && options.gateway.available) {
      const remote = await options.gateway.getPaymentStatus(payment.providerRef);
      if (remote.status === "succeeded" || remote.status === "failed") {
        await options.payments.applyWebhook(
          `sync:${remote.paymentId}:${remote.status}`,
          remote.paymentId,
          remote.status,
        );
        payment = await options.payments.findForOwner(bookingId, userId) ?? payment;
      }
    }

    res.status(200).json(publicPayment(payment, {
      publishableKey: options.publishableKey,
      webUrl: options.hyperswitchWebUrl,
      sandboxMode: options.sandboxMode,
    }));
  });

  router.post("/:bookingId/payment/refund", requireAuth, csrfGuard, async (req, res) => {
    const userId = currentUserId(req);
    const { bookingId } = paymentParams.parse(req.params);
    const payment = await options.payments.findForOwner(bookingId, userId);
    if (!payment || !payment.providerRef) {
      throw new AppError(404, "not_found", "Ressource introuvable");
    }
    if (payment.status !== "succeeded") {
      throw new AppError(409, "payment_conflict", "Seul un paiement confirmé peut être remboursé");
    }
    if (!options.gateway.available) {
      throw new AppError(503, "payments_disabled", "Le paiement n'est pas configuré");
    }
    const refund = await options.gateway.createRefund({
      paymentId: payment.providerRef,
      refundId: `ref_${randomUUID().replaceAll("-", "")}`,
      amountCents: payment.amountCents,
      reason: "requested_by_customer",
    });
    res.status(200).json({
      refundId: refund.refundId,
      paymentId: refund.paymentId,
      status: refund.status,
      amountCents: refund.amountCents,
    });
  });

  return router;
}

// [SÉCURITÉ : signature] Le HMAC-SHA512 est calculé sur les octets bruts avant toute désérialisation JSON.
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
  payments: PaymentsRepository;
  webhookSecret?: string;
}) {
  const router = Router();

  router.post("/", async (req, res) => {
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
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
      throw new AppError(400, "validation_error", "Événement webhook invalide");
    }
    // [FIX : webhooks non terminaux] Hyperswitch peut émettre payment_created ou des événements
    // d'action 3DS : la signature est déjà vérifiée, on acquitte sans transition d'état.
    const eventType = (payload as { event_type?: unknown }).event_type;
    if (eventType !== "payment_succeeded" && eventType !== "payment_failed") {
      res.status(200).json({ received: true, ignored: true });
      return;
    }

    const parsed = hyperswitchWebhook.safeParse(payload);
    if (!parsed.success) throw new AppError(400, "validation_error", "Événement webhook invalide");

    const status = parsed.data.event_type === "payment_succeeded" ? "succeeded" : "failed";
    const result = await options.payments.applyWebhook(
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
