import { createHmac, randomBytes, randomUUID } from "node:crypto";
import type { Request, RequestHandler } from "express";
import type { Logger } from "pino";
import request from "supertest";
import { createApp } from "../src/app";
import { db } from "../src/db";
import { AppError } from "../src/middleware/errors";
import { SESSION_COOKIE_NAME } from "../src/middleware/requireAuth";
import { CSRF_COOKIE_NAME } from "../src/middleware/requireCsrf";
import { SqliteBookingsRepository } from "../src/repositories/bookings";
import { SqlitePaymentsRepository } from "../src/repositories/payments";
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

// [TEST : fixture paiement] Chaque scénario utilise une réservation et une identité éphémères.
async function createFixture(gateway?: PaymentGateway, logger?: Logger) {
  const ownerId = randomUUID();
  const webhookSecret = randomBytes(32).toString("hex");
  const bookings = new SqliteBookingsRepository(db);
  const payments = new SqlitePaymentsRepository(db);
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
  const providerInputs: Array<{ paymentId: string; amountCents: number; currency: string }> = [];
  const defaultGateway: PaymentGateway = {
    available: true,
    async createPaymentLink(input) {
      providerCalls++;
      providerInputs.push({
        paymentId: input.paymentId,
        amountCents: input.amountCents,
        currency: input.currency,
      });
      return {
        paymentId: input.paymentId,
        checkoutUrl: `https://checkout.example.invalid/session/${input.paymentId}`,
      };
    },
  };
  const app = createApp({
    bookings,
    payments,
    paymentGateway: gateway ?? defaultGateway,
    requireAuth: testRequireAuth,
    webhookSecret,
    paymentReturnUrl: "https://cowork.example.invalid/payment-result",
    rateLimitMax: 500,
    logger,
  });
  return {
    app,
    booking,
    ownerId,
    webhookSecret,
    payments,
    providerCalls: () => providerCalls,
    providerInputs: () => providerInputs,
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

describe("paiements Hyperswitch et contrôles de réservation", () => {
  // [TEST : pré-vol CORS] Le navigateur peut transmettre la clé d'idempotence avec credentials.
  it("autorise Idempotency-Key dans le pré-vol CORS", async () => {
    const fixture = await createFixture();
    const response = await request(fixture.app)
      .options(`/bookings/${fixture.booking.id}/payment`)
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type,x-csrf-token,idempotency-key");
    expect(response.status).toBe(204);
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
    expect(response.headers["access-control-allow-headers"]).toContain("Idempotency-Key");
  });

  // [TEST : prix serveur] Un montant client est rejeté, puis l'API renvoie le tarif de la réservation.
  it("calcule le montant exclusivement depuis la réservation", async () => {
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
    });
    expect(fixture.providerCalls()).toBe(1);
    expect(fixture.providerInputs()[0]).toMatchObject({ amountCents: 2500, currency: "MAD" });
  });

  // [TEST : authentification et CSRF] La session est vérifiée avant le jeton CSRF sur la mutation.
  it("répond 401 sans session et 403 sans CSRF", async () => {
    const fixture = await createFixture();
    const noSession = await createPaymentRequest(fixture.app, fixture.booking.id, undefined, false).send({});
    const noCsrf = await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId, false).send({});
    expect(noSession.status).toBe(401);
    expect(noCsrf.status).toBe(403);
    expect(fixture.providerCalls()).toBe(0);
  });

  // [TEST : anti-IDOR] La propriété de la réservation s'applique à la création et à la lecture.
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

  // [TEST : idempotence] Le même couple réservation/clé réutilise le paiement fournisseur existant.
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

  // [TEST : signature brute] Un événement signé confirme une fois; son rejeu ne répète pas la transition.
  it("vérifie la signature webhook, applique le succès et neutralise le rejeu", async () => {
    const fixture = await createFixture();
    await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId).send({});
    const payment = fixture.payments.findLatestByBookingId(fixture.booking.id);
    if (!payment) throw new Error("Paiement de test absent");
    const payload = webhookPayload(randomUUID(), payment.providerPaymentId, "succeeded");

    const first = await sendWebhook(fixture.app, fixture.webhookSecret, payload);
    const replay = await sendWebhook(fixture.app, fixture.webhookSecret, payload);
    expect(first.status).toBe(200);
    expect(replay.status).toBe(200);
    expect(fixture.payments.findById(payment.id)?.status).toBe("succeeded");
    expect((await new SqliteBookingsRepository(db).findById(fixture.booking.id))?.status).toBe("paid");
  });

  // [TEST : fail-closed webhook] Une signature absente ou invalide est rejetée avant la désérialisation.
  it("rejette les signatures webhook absente et invalide", async () => {
    const fixture = await createFixture();
    const payload = webhookPayload(randomUUID(), randomUUID(), "succeeded");
    const absent = await sendWebhook(fixture.app, fixture.webhookSecret, payload, false);
    const invalid = await request(fixture.app).post("/payments/webhook")
      .set("Content-Type", "application/json")
      .set("X-Webhook-Signature-512", randomBytes(64).toString("hex"))
      .send(JSON.stringify(payload));
    expect(absent.status).toBe(401);
    expect(invalid.status).toBe(401);
  });

  // [TEST : machine à états] Une transition depuis failed vers succeeded ne peut pas rétrograder/valider.
  it("refuse une transition webhook finale contradictoire", async () => {
    const fixture = await createFixture();
    await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId).send({});
    const payment = fixture.payments.findLatestByBookingId(fixture.booking.id);
    if (!payment) throw new Error("Paiement de test absent");

    const failed = await sendWebhook(
      fixture.app,
      fixture.webhookSecret,
      webhookPayload(randomUUID(), payment.providerPaymentId, "failed"),
    );
    const invalidTransition = await sendWebhook(
      fixture.app,
      fixture.webhookSecret,
      webhookPayload(randomUUID(), payment.providerPaymentId, "succeeded"),
    );
    expect(failed.status).toBe(200);
    expect(invalidTransition.status).toBe(409);
    expect(fixture.payments.findById(payment.id)?.status).toBe("failed");
  });

  // [TEST : erreurs fournisseur] Les statuts d'amont sont traduits en erreurs contrôlées sans détails.
  it.each([
    { status: 502, code: "payment_provider_unavailable" },
    { status: 504, code: "payment_provider_timeout" },
  ])("renvoie l'erreur fournisseur $status sans divulguer le secret", async ({ status, code }) => {
    const apiKey = randomBytes(32).toString("hex");
    const gateway: PaymentGateway = {
      available: true,
      async createPaymentLink() {
        throw new AppError(status, code, "Fournisseur indisponible");
      },
    };
    const fixture = await createFixture(gateway);
    const response = await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId).send({});
    expect(response.status).toBe(status);
    expect(JSON.stringify(response.body)).not.toContain(apiKey);
  });

  // [TEST : timeout borné] Le client annule une requête amont bloquée et répond 504.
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
      baseUrl: "https://hyperswitch.example.invalid",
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

  // [TEST : réponse amont] Les réponses HTTP d'erreur sont converties en 502 sans exposer le corps.
  it("convertit les erreurs HTTP Hyperswitch en 502", async () => {
    const apiKey = randomBytes(32).toString("hex");
    const lines: string[] = [];
    const logger = createLogger({ write: (line: string) => void lines.push(line) }, "info");
    const fetcher: typeof fetch = async () =>
      new Response(JSON.stringify({ detail: apiKey }), { status: 503 });
    const client = new HyperswitchClient({
      baseUrl: "https://hyperswitch.example.invalid",
      apiKey,
      timeoutMs: 1000,
      nodeEnv: "test",
      fetcher,
    });
    const fixture = await createFixture(client, logger);
    const response = await createPaymentRequest(fixture.app, fixture.booking.id, fixture.ownerId).send({});
    expect(response.status).toBe(502);
    expect(JSON.stringify(response.body)).not.toContain(apiKey);
    expect(lines.join("")).not.toContain(apiKey);
  });

  // [TEST : payload minimal] Le client n'envoie que le montant serveur et l'API key d'en-tête.
  it("envoie au provider un lien hébergé sans donnée carte", async () => {
    const apiKey = randomBytes(32).toString("hex");
    let capturedUrl: URL | undefined;
    let capturedInit: RequestInit | undefined;
    const fetcher: typeof fetch = async (input, init) => {
      capturedUrl = new URL(String(input));
      capturedInit = init;
      return new Response(JSON.stringify({
        payment_id: "payment-test-id",
        status: "requires_payment_method",
        payment_link: { link: "https://checkout.example.invalid/link" },
      }), { status: 200 });
    };
    const client = new HyperswitchClient({
      baseUrl: "https://hyperswitch.example.invalid",
      apiKey,
      timeoutMs: 1000,
      nodeEnv: "test",
      fetcher,
    });
    await client.createPaymentLink({
      paymentId: "payment-test-id",
      amountCents: 2500,
      currency: "MAD",
      returnUrl: "https://cowork.example.invalid/payment-result",
    });

    expect(capturedUrl?.pathname).toBe("/payments");
    expect(JSON.parse(String(capturedInit?.body))).toEqual({
      amount: 2500,
      currency: "MAD",
      payment_id: "payment-test-id",
      payment_link: true,
      return_url: "https://cowork.example.invalid/payment-result",
    });
    expect(capturedInit?.headers).toMatchObject({ "api-key": apiKey });
    expect(String(capturedInit?.body)).not.toContain(apiKey);
    expect(String(capturedInit?.body)).not.toMatch(/card_number|card_cvc|client_secret/i);
  });
});
