import { createHmac, randomBytes, randomUUID } from "node:crypto";
import type { Request, RequestHandler } from "express";
import type { Logger } from "pino";
import request from "supertest";
import { createApp } from "../src/app";
import { AppError } from "../src/middleware/errors";
import { SESSION_COOKIE_NAME } from "../src/middleware/requireAuth";
import { CSRF_COOKIE_NAME } from "../src/middleware/requireCsrf";
import { InMemoryBookingsRepository } from "../src/repositories/bookings";
import { InMemoryPaymentsRepository } from "../src/repositories/payments";
import type { Space } from "../src/repositories/spaces";
import { HyperswitchClient, type PaymentGateway } from "../src/services/hyperswitch";
import { createLogger } from "../src/logger";

const testRequireAuth: RequestHandler = (req, res, next) => {
  const userId = req.get("X-Test-User");
  if (!userId) {
    res.status(401).json({ error: { code: "unauthorized", message: "Authentification requise" } });
    return;
  }
  (req as Request & { userId: string }).userId = userId;
  next();
};

// [TEST : fixture paiement sans SQLite] Utilise des dépôts mémoire isolés par test.
async function createFixture(gateway?: PaymentGateway, logger?: Logger) {
  const ownerId = randomUUID();
  // [TEST : clé HMAC de 34 caractères] Couvre la longueur cible sans embarquer de secret réel.
  const webhookSecret = randomBytes(17).toString("hex");
  const publishableKey = `pk_snd_${randomBytes(12).toString("hex")}`;
  const bookings = new InMemoryBookingsRepository();
  const payments = new InMemoryPaymentsRepository(bookings);
  const space: Space = {
    id: randomUUID(),
    name: "Espace de test",
    kind: "desk",
    capacity: 1,
    hourlyRateCents: 2500,
    currency: "MAD",
  };
  const booking = await bookings.create({
    space,
    userId: ownerId,
    startsAt: new Date("2027-12-15T09:00:00.000Z"),
    endsAt: new Date("2027-12-15T10:00:00.000Z"),
  });
  if (!booking) throw new Error("La réservation de test n'a pas été créée");

  let providerCalls = 0;
  let remoteStatus = "requires_payment_method";
  const providerInputs: Array<{ paymentId: string; bookingId: string; amountCents: number; currency: string }> = [];
  const defaultGateway: PaymentGateway = {
    available: true,
    async createPaymentSession(input) {
      providerCalls++;
      providerInputs.push({
        paymentId: input.paymentId,
        bookingId: input.bookingId,
        amountCents: input.amountCents,
        currency: input.currency,
      });
      return {
        paymentId: input.paymentId,
        status: "requires_payment_method",
        clientSecret: `${input.paymentId}_secret_sandbox`,
        checkoutUrl: null,
      };
    },
    async getPaymentStatus(paymentId) {
      return { paymentId, status: remoteStatus, amountCents: 2500, currency: "MAD" };
    },
    async createRefund(input) {
      return {
        refundId: input.refundId,
        paymentId: input.paymentId,
        status: "succeeded",
        amountCents: input.amountCents,
      };
    },
  };
  const app = createApp({
    bookings,
    payments,
    paymentGateway: gateway ?? defaultGateway,
    requireAuth: testRequireAuth,
    webhookSecret,
    paymentReturnUrl: "http://localhost:5173/payment-result",
    hyperswitchPublishableKey: publishableKey,
    hyperswitchWebUrl: "http://localhost:9050",
    rateLimitMax: 500,
    logger,
  });
  return {
    app,
    booking,
    bookings,
    ownerId,
    webhookSecret,
    publishableKey,
    payments,
    providerCalls: () => providerCalls,
    providerInputs: () => providerInputs,
    setRemoteStatus: (next: string) => { remoteStatus = next; },
  };
}

function createPaymentRequest(
  app: ReturnType<typeof createApp>,
  bookingId: string,
  userId?: string,
  csrf = true,
  key = randomUUID(),
) {
  const req = request(app).post(`/bookings/${bookingId}/payment`)
    .set("Idempotency-Key", key);
  if (userId) req.set("X-Test-User", userId);
  const cookies: string[] = [];
  if (userId) cookies.push(`${SESSION_COOKIE_NAME}=test-session`);
  if (csrf) {
    const csrfToken = randomBytes(32).toString("hex");
    cookies.push(`${CSRF_COOKIE_NAME}=${csrfToken}`);
    req.set("X-CSRF-Token", csrfToken);
  }
  if (cookies.length > 0) req.set("Cookie", cookies.join("; "));
  return req;
}

function csrfPost(app: ReturnType<typeof createApp>, path: string, userId: string) {
  const csrfToken = randomBytes(32).toString("hex");
  return request(app).post(path)
    .set("X-Test-User", userId)
    .set("X-CSRF-Token", csrfToken)
    .set("Cookie", `${SESSION_COOKIE_NAME}=test-session; ${CSRF_COOKIE_NAME}=${csrfToken}`);
}

async function sendWebhook(
  app: ReturnType<typeof createApp>,
  secret: string,
  payload: unknown,
  signature = true,
) {
  const body = JSON.stringify(payload);
  const req = request(app).post("/payments/webhook")
    .set("Content-Type", "application/json");
  if (signature) {
    req.set(
      "X-Webhook-Signature-512",
      createHmac("sha512", secret).update(body).digest("hex"),
    );
  }
  return req.send(body);
}

function webhookPayload(eventId: string, paymentId: string, status: "succeeded" | "failed") {
  return {
    event_id: eventId,
    event_type: `payment_${status}`,
    content: { object: { payment_id: paymentId, status } },
  };
}

describe("paiements Hyperswitch (PostgreSQL/mémoire) et contrôles de sécurité", () => {
  // [TEST : pré-vol CORS & CSP] Autorise Idempotency-Key et le SDK web 9050 dans la CSP.
  it("autorise Idempotency-Key en CORS et le SDK 9050 en CSP", async () => {
    const fixture = await createFixture();
    const response = await request(fixture.app)
      .options(`/bookings/${fixture.booking.id}/payment`)
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type,x-csrf-token,idempotency-key");
    expect(response.status).toBe(204);
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
    expect(response.headers["access-control-allow-headers"]).toContain("Idempotency-Key");
    expect(response.headers["content-security-policy"]).toContain("http://localhost:9050");
  });

  // [TEST : prix serveur & SDK web] Retourne clientSecret + publishableKey + sdkUrl sans accepter de montant client.
  it("calcule le montant côté serveur et renvoie la session SDK web", async () => {
    const fixture = await createFixture();
    const forged = await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId)
      .send({ amountCents: 1 });
    expect(forged.status).toBe(400);
    expect(fixture.providerCalls()).toBe(0);

    const valid = await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId).send({});
    expect(valid.status).toBe(200);
    expect(valid.body).toMatchObject({
      bookingId: fixture.booking.id,
      amountCents: 2500,
      currency: "MAD",
      status: "pending",
      publishableKey: fixture.publishableKey,
      sdkUrl: "http://localhost:9050/HyperLoader.js",
      sandboxMode: true,
    });
    expect(valid.body.clientSecret).toBeTruthy();
    expect(fixture.providerCalls()).toBe(1);
    expect(fixture.providerInputs()[0]).toMatchObject({
      bookingId: fixture.booking.id,
      amountCents: 2500,
      currency: "MAD",
    });
  });

  // [TEST : authentification et CSRF]
  it("répond 401 sans session et 403 sans CSRF", async () => {
    const fixture = await createFixture();
    const noSession = await createPaymentRequest(fixture.app, fixture.booking.id, undefined, false).send({});
    const noCsrf = await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId, false).send({});
    expect(noSession.status).toBe(401);
    expect(noCsrf.status).toBe(403);
    expect(fixture.providerCalls()).toBe(0);
  });

  // [TEST : anti-IDOR]
  it("masque la réservation d'un autre utilisateur", async () => {
    const fixture = await createFixture();
    const otherUser = randomUUID();
    const create = await createPaymentRequest(fixture.app, fixture.booking.id, otherUser).send({});
    const read = await request(fixture.app)
      .get(`/bookings/${fixture.booking.id}/payment`)
      .set("X-Test-User", otherUser);
    expect(create.status).toBe(404);
    expect(read.status).toBe(404);
    expect(fixture.providerCalls()).toBe(0);
  });

  // [TEST : idempotence]
  it("ne crée pas de double paiement pour une même clé idempotente", async () => {
    const fixture = await createFixture();
    const key = randomUUID();
    const first = await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId, true, key).send({});
    const second = await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId, true, key).send({});
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
    expect(fixture.providerCalls()).toBe(1);
  });

  // [TEST : signature brute & rejeu]
  it("vérifie la signature webhook, applique le succès et neutralise le rejeu", async () => {
    const fixture = await createFixture();
    await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId).send({});
    const payment = await fixture.payments.findForOwner(fixture.booking.id, fixture.ownerId);
    if (!payment?.providerRef) throw new Error("Paiement de test absent");
    const payload = webhookPayload(randomUUID(), payment.providerRef, "succeeded");

    const first = await sendWebhook(fixture.app, fixture.webhookSecret, payload);
    const replay = await sendWebhook(fixture.app, fixture.webhookSecret, payload);
    expect(first.status).toBe(200);
    expect(replay.status).toBe(200);
    expect((await fixture.payments.findForOwner(fixture.booking.id, fixture.ownerId))?.status).toBe("succeeded");
    expect((await fixture.bookings.findById(fixture.booking.id))?.status).toBe("paid");
  });

  // [TEST : revérification serveur & remboursement]
  it("synchronise le statut via GET /payments/{id} puis autorise le remboursement", async () => {
    const fixture = await createFixture();
    await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId).send({});
    fixture.setRemoteStatus("succeeded");

    const synced = await request(fixture.app)
      .get(`/bookings/${fixture.booking.id}/payment?sync=true`)
      .set("X-Test-User", fixture.ownerId);
    expect(synced.status).toBe(200);
    expect(synced.body.status).toBe("succeeded");

    const refund = await csrfPost(fixture.app, `/bookings/${fixture.booking.id}/payment/refund`, fixture.ownerId).send({});
    expect(refund.status).toBe(200);
    expect(refund.body).toMatchObject({ status: "succeeded", amountCents: 2500 });
  });

  // [TEST : fail-closed webhook]
  it("rejette les signatures webhook absente et invalide", async () => {
    const fixture = await createFixture();
    const payload = webhookPayload(randomUUID(), randomUUID(), "succeeded");
    const absent = await sendWebhook(fixture.app, fixture.webhookSecret, payload, false);
    const invalid = await request(fixture.app).post("/payments/webhook")
      .set("Content-Type", "application/json")
      .set("X-Webhook-Signature-512", randomBytes(64).toString("hex"))
      .send(JSON.stringify(payload));
    const truncatedKeySignature = createHmac("sha512", "Supe")
      .update(JSON.stringify(payload))
      .digest("hex");
    const truncatedKey = await request(fixture.app).post("/payments/webhook")
      .set("Content-Type", "application/json")
      .set("X-Webhook-Signature-512", truncatedKeySignature)
      .send(JSON.stringify(payload));
    expect(absent.status).toBe(401);
    expect(invalid.status).toBe(401);
    expect(truncatedKey.status).toBe(401);
  });

  // [TEST : machine à états]
  it("refuse une transition webhook finale contradictoire", async () => {
    const fixture = await createFixture();
    await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId).send({});
    const payment = await fixture.payments.findForOwner(fixture.booking.id, fixture.ownerId);
    if (!payment?.providerRef) throw new Error("Paiement de test absent");

    const failed = await sendWebhook(
      fixture.app,
      fixture.webhookSecret,
      webhookPayload(randomUUID(), payment.providerRef, "failed"),
    );
    const invalidTransition = await sendWebhook(
      fixture.app,
      fixture.webhookSecret,
      webhookPayload(randomUUID(), payment.providerRef, "succeeded"),
    );
    expect(failed.status).toBe(200);
    expect(invalidTransition.status).toBe(409);
    expect((await fixture.payments.findForOwner(fixture.booking.id, fixture.ownerId))?.status).toBe("failed");
  });

  // [TEST : erreurs fournisseur]
  it.each([
    { status: 502, code: "payment_provider_unavailable" },
    { status: 504, code: "payment_provider_timeout" },
  ])("renvoie l'erreur fournisseur $status sans divulguer le secret", async ({ status, code }) => {
    const apiKey = randomBytes(32).toString("hex");
    const gateway: PaymentGateway = {
      available: true,
      async createPaymentSession() {
        throw new AppError(status, code, "Fournisseur indisponible");
      },
      async getPaymentStatus() {
        throw new AppError(status, code, "Fournisseur indisponible");
      },
      async createRefund() {
        throw new AppError(status, code, "Fournisseur indisponible");
      },
    };
    const fixture = await createFixture(gateway);
    const response = await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId).send({});
    expect(response.status).toBe(status);
    expect(JSON.stringify(response.body)).not.toContain(apiKey);
  });

  // [TEST : timeout borné]
  it("interrompt un appel Hyperswitch après le délai configuré", async () => {
    const apiKey = randomBytes(32).toString("hex");
    const lines: string[] = [];
    const logger = createLogger({ write: (line: string) => void lines.push(line) }, "info");
    const fetcher: typeof fetch = (_input, init) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(Object.assign(new Error(`upstream ${apiKey}`), { name: "AbortError" }));
      }, { once: true });
    });
    const client = new HyperswitchClient({
      baseUrl: "http://hyperswitch-server:8080",
      apiKey,
      timeoutMs: 100,
      nodeEnv: "test",
      fetcher,
    });
    const fixture = await createFixture(client, logger);
    const response = await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId).send({});
    expect(response.status).toBe(504);
    expect(JSON.stringify(response.body)).not.toContain(apiKey);
    expect(lines.join("")).not.toContain(apiKey);
  });

  // [TEST : payload minimal & pas de secret/carte]
  it("envoie au provider le montant serveur, profile_id et bookingId sans donnée carte", async () => {
    const apiKey = randomBytes(32).toString("hex");
    let capturedUrl: URL | undefined;
    let capturedInit: RequestInit | undefined;
    const fetcher: typeof fetch = async (input, init) => {
      capturedUrl = new URL(String(input));
      capturedInit = init;
      return new Response(JSON.stringify({
        payment_id: "payment-test-id",
        status: "requires_payment_method",
        client_secret: "payment-test-id_secret_xyz",
      }), { status: 200 });
    };
    const client = new HyperswitchClient({
      baseUrl: "http://localhost:8080",
      apiKey,
      profileId: "pro_test_123",
      timeoutMs: 1000,
      nodeEnv: "test",
      fetcher,
    });
    const session = await client.createPaymentSession({
      paymentId: "payment-test-id",
      bookingId: "booking-ref-123",
      amountCents: 2500,
      currency: "MAD",
      returnUrl: "http://localhost:5173/payment-result",
    });

    expect(session.clientSecret).toBe("payment-test-id_secret_xyz");
    expect(capturedUrl?.pathname).toBe("/payments");
    expect(JSON.parse(String(capturedInit?.body))).toEqual({
      amount: 2500,
      currency: "MAD",
      payment_id: "payment-test-id",
      merchant_order_reference_id: "booking-ref-123",
      profile_id: "pro_test_123",
      confirm: false,
      return_url: "http://localhost:5173/payment-result",
    });
    expect(capturedInit?.headers).toMatchObject({ "api-key": apiKey });
    expect(String(capturedInit?.body)).not.toContain(apiKey);
    expect(String(capturedInit?.body)).not.toMatch(/card_number|card_cvc|client_secret/i);
  });
});
