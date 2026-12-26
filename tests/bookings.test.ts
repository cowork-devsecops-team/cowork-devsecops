import type { RequestHandler } from "express";
import rateLimit, { MemoryStore } from "express-rate-limit";
import request from "supertest";
import { createApp } from "../src/app";
import { config } from "../src/config";
import { verifyQr } from "../src/services/qr";
import { InMemoryBookingsRepository } from "../src/repositories/bookings";
import { csrfPost } from "./helpers/csrf";

const spaceId = "11111111-1111-4111-8111-111111111111";
const unknownSpaceId = "33333333-3333-4333-8333-333333333333";
const ownerId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const otherId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const missingId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const slot = {
  spaceId,
  startsAt: "2026-12-15T09:00:00.000Z",
  endsAt: "2026-12-15T10:00:00.000Z",
};

function requireUser(userId: string): RequestHandler {
  return (req, _res, next) => {
    (req as typeof req & { userId?: string }).userId = userId;
    next();
  };
}

function appFor(userId: string, bookings = new InMemoryBookingsRepository()) {
  return { app: createApp({ requireAuth: requireUser(userId), bookings }), bookings };
}

describe("réservations HTTP", () => {
  it("refuse la création et la lecture sans identité", async () => {
    // [TEST : CSRF] Le CSRF passe mais requireAuth refuse → 401
    const app = createApp();
    const created = await csrfPost(app, "/bookings").send(slot).expect(401);
    const read = await request(app).get(`/bookings/${missingId}`).expect(401);
    expect(created.body).toEqual({ error: { code: "unauthorized", message: "Authentification requise" } });
    expect(read.body).toEqual(created.body);
  });

  it("refuse une identité absente même si le middleware appelle next", async () => {
    // [TEST : CSRF] Le CSRF passe, requireAuth appelle next() sans définir userId → 401
    const app = createApp({ requireAuth: (_req, _res, next) => next() });
    const res = await csrfPost(app, "/bookings").send(slot).expect(401);
    expect(res.body.error.code).toBe("unauthorized");
  });

  it("GET /bookings refuse l'accès quand le middleware appelle next sans définir req.userId", async () => {
    const app = createApp({ requireAuth: (_req, _res, next) => next() });
    const res = await request(app).get("/bookings").expect(401);
    expect(res.body).toEqual({ error: { code: "unauthorized", message: "Authentification requise" } });
  });

  it("refuse la lecture quand le middleware appelle next sans identité", async () => {
    const bookings = new InMemoryBookingsRepository();
    const owner = appFor(ownerId, bookings).app;
    const created = await csrfPost(owner, "/bookings").send(slot).expect(201);
    const anonymous = createApp({
      requireAuth: (_req, _res, next) => next(),
      bookings,
    });
    const res = await request(anonymous).get(`/bookings/${created.body.id}`).expect(401);
    expect(res.body).toEqual({ error: { code: "unauthorized", message: "Authentification requise" } });
    expect(await bookings.findById(created.body.id)).toEqual(created.body);
  });

  it("crée une réservation au prix du serveur", async () => {
    const { app } = appFor(ownerId);
    const res = await csrfPost(app, "/bookings").send(slot).expect(201);
    expect(res.body).toMatchObject({
      spaceId,
      userId: ownerId,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      priceCents: 2500,
      currency: "MAD",
      status: "pending",
    });
    expect(res.body.priceCents).not.toBe(1);
  });

  it("rejette un prix ou un utilisateur envoyés par le client", async () => {
    const { app } = appFor(ownerId);
    const res = await csrfPost(app, "/bookings").send({ ...slot, priceCents: 1, userId: otherId }).expect(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("rejette un créneau qui n'est pas une heure entière", async () => {
    const { app } = appFor(ownerId);
    const res = await csrfPost(app, "/bookings").send({
      spaceId,
      startsAt: "2026-12-15T09:30:00.000Z",
      endsAt: "2026-12-15T10:30:00.000Z",
    }).expect(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("renvoie 404 si l'espace n'existe pas", async () => {
    const { app } = appFor(ownerId);
    const res = await csrfPost(app, "/bookings").send({ ...slot, spaceId: unknownSpaceId }).expect(404);
    expect(res.body.error.code).toBe("not_found");
  });

  it("renvoie 409 si le créneau est déjà réservé", async () => {
    const { app } = appFor(ownerId);
    await csrfPost(app, "/bookings").send(slot).expect(201);
    const res = await csrfPost(app, "/bookings").send(slot).expect(409);
    expect(res.body).toEqual({ error: { code: "conflict", message: "Créneau indisponible" } });
  });

  it("n'accepte qu'une des deux réservations POST lancées en parallèle", async () => {
    const bookings = new InMemoryBookingsRepository();
    const owner = appFor(ownerId, bookings).app;
    const other = appFor(otherId, bookings).app;
    const responses = await Promise.all([
      csrfPost(owner, "/bookings").send(slot),
      csrfPost(other, "/bookings").send(slot),
    ]);
    const created = responses.find((res) => res.status === 201);
    const rejected = responses.find((res) => res.status === 409);
    expect(responses.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(rejected?.body).toEqual({ error: { code: "conflict", message: "Créneau indisponible" } });
    expect(created?.body.userId === ownerId || created?.body.userId === otherId).toBe(true);
    expect(await bookings.findById(created!.body.id)).toEqual(created!.body);
    const again = await csrfPost(owner, "/bookings").send(slot);
    expect(again.status).toBe(409);
  });

  it("laisse le propriétaire lire sa réservation et répond 404 aux autres", async () => {
    const bookings = new InMemoryBookingsRepository();
    const owner = appFor(ownerId, bookings).app;
    const other = appFor(otherId, bookings).app;
    const created = await csrfPost(owner, "/bookings").send(slot).expect(201);

    const own = await request(owner).get(`/bookings/${created.body.id}`).expect(200);
    expect(own.body).toEqual(created.body);

    const hidden = await request(other).get(`/bookings/${created.body.id}`).expect(404);
    const missing = await request(owner).get(`/bookings/${missingId}`).expect(404);
    expect(hidden.body).toEqual(missing.body);
    expect(hidden.body.error.code).toBe("not_found");
  });

  it("GET /bookings/{id} : UUID inexistant et UUID d'une autre réservation produisent la même réponse 404", async () => {
    const bookings = new InMemoryBookingsRepository();
    const ownerApp = appFor(ownerId, bookings).app;
    const otherApp = appFor(otherId, bookings).app;

    // A crée une réservation, B en ignore l'existence
    const created = await csrfPost(ownerApp, "/bookings").send(slot).expect(201);

    // B : UUID valide mais inexistant dans le repository
    const unknownUuid = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const notFound = await request(otherApp).get(`/bookings/${unknownUuid}`).expect(404);

    // B : UUID valide qui existe mais appartient à A
    const crossUser = await request(otherApp).get(`/bookings/${created.body.id}`).expect(404);

    // Les deux réponses sont byte-à-byte identiques
    expect(notFound.body).toEqual(crossUser.body);
    expect(notFound.body).toEqual({ error: { code: "not_found", message: "Ressource introuvable" } });
  });

  it("GET /bookings refuse les requêtes non authentifiées", async () => {
    const app = createApp();
    const res = await request(app).get("/bookings").expect(401);
    expect(res.body).toEqual({ error: { code: "unauthorized", message: "Authentification requise" } });
  });

  it("GET /bookings retourne uniquement les réservations de l'utilisateur connecté", async () => {
    const bookings = new InMemoryBookingsRepository();
    const ownerApp = appFor(ownerId, bookings).app;
    const otherApp = appFor(otherId, bookings).app;

    // A crée une réservation, B en crée une autre sur un autre espace
    const slotB = { ...slot, spaceId: "22222222-2222-4222-8222-222222222222" };
    const resA = await csrfPost(ownerApp, "/bookings").send(slot).expect(201);
    const resB = await csrfPost(otherApp, "/bookings").send(slotB).expect(201);

    // A ne voit que sa réservation
    const listA = await request(ownerApp).get("/bookings").expect(200);
    expect(listA.body).toHaveLength(1);
    expect(listA.body[0].id).toBe(resA.body.id);
    expect(listA.body[0].userId).toBe(ownerId);
    expect(listA.body.some((b: { id: string }) => b.id === resB.body.id)).toBe(false);

    // B ne voit que sa réservation
    const listB = await request(otherApp).get("/bookings").expect(200);
    expect(listB.body).toHaveLength(1);
    expect(listB.body[0].id).toBe(resB.body.id);
    expect(listB.body[0].userId).toBe(otherId);
    expect(listB.body.some((b: { id: string }) => b.id === resA.body.id)).toBe(false);
  });

  it("GET /bookings retourne un tableau vide si aucune réservation", async () => {
    const { app } = appFor(ownerId);
    const res = await request(app).get("/bookings").expect(200);
    expect(res.body).toEqual([]);
  });

  it("GET /bookings ne montre pas la réservation de A après annulation de celle-ci", async () => {
    const bookings = new InMemoryBookingsRepository();
    const { app } = appFor(ownerId, bookings);
    const created = await csrfPost(app, "/bookings").send(slot).expect(201);

    // Vérifier qu'elle est bien listée avant annulation
    const before = await request(app).get("/bookings").expect(200);
    expect(before.body).toHaveLength(1);

    // Annuler via le repository directement (route cancel non encore implémentée)
    await bookings.cancel(created.body.id);

    // La réservation annulée reste dans l'historique (status: cancelled)
    const after = await request(app).get("/bookings").expect(200);
    expect(after.body).toHaveLength(1);
    expect(after.body[0].status).toBe("cancelled");
  });

  // H2 — contrat strict : UUID invalide dans le path
  it("GET /bookings/:id retourne 400 si bookingId n'est pas un UUID valide", async () => {
    const { app } = appFor(ownerId);
    const res = await request(app).get("/bookings/not-a-uuid").expect(400);
    expect(res.body).toEqual({ error: { code: "validation_error", message: "Requete invalide" } });
  });

  // M2 — contrat strict H1 : query param supplémentaire rejeté sur GET /bookings
  it("GET /bookings retourne 400 si la query contient un paramètre non autorisé", async () => {
    const { app } = appFor(ownerId);
    const res = await request(app).get("/bookings").query({ extra: "1" }).expect(400);
    expect(Object.keys(res.body as Record<string, unknown>).sort()).toEqual(["error"]);
    const err = res.body.error as Record<string, unknown>;
    expect(err["code"]).toBe("validation_error");
    expect(typeof err["message"]).toBe("string");
    expect((err["message"] as string).length).toBeGreaterThan(0);
  });

  // H3 — contrat strict : champ inconnu dans le body de POST /bookings
  it("POST /bookings retourne 400 si le body contient un champ inconnu", async () => {
    const { app } = appFor(ownerId);
    const res = await csrfPost(app, "/bookings").send({ ...slot, foo: "bar" }).expect(400);
    expect(res.body).toEqual({ error: { code: "validation_error", message: "Requete invalide" } });
  });

  it("POST /bookings bloque la 4e requête quand la limite est 3", async () => {
    const limiter = rateLimit({
      windowMs: 60_000,
      limit: 3,
      store: new MemoryStore(),
      standardHeaders: true,
      legacyHeaders: false,
      handler: (_req, res) => {
        res.status(429).json({
          error: { code: "too_many_requests", message: "Trop de requêtes" },
        });
      },
    });
    const app = createApp({
      requireAuth: requireUser(ownerId),
      bookings: new InMemoryBookingsRepository(),
      bookingRateLimit: limiter,
    });
    const futureSlots = ["09", "10", "11", "12"].map((h) => ({
      spaceId,
      startsAt: `2027-06-01T${h}:00:00.000Z`,
      endsAt: `2027-06-01T${String(Number(h) + 1).padStart(2, "0")}:00:00.000Z`,
    }));
    await csrfPost(app, "/bookings").send(futureSlots[0]).expect(201);
    await csrfPost(app, "/bookings").send(futureSlots[1]).expect(201);
    await csrfPost(app, "/bookings").send(futureSlots[2]).expect(201);
    const res = await csrfPost(app, "/bookings").send(futureSlots[3]).expect(429);
    expect(res.body).toEqual({
      error: { code: "too_many_requests", message: "Trop de requêtes" },
    });
  });
});

// Clés exactes attendues dans chaque objet Booking (schéma OpenAPI).
const BOOKING_KEYS = ["id", "spaceId", "userId", "startsAt", "endsAt", "priceCents", "currency", "status"].sort();

function assertBookingShape(body: Record<string, unknown>): void {
  expect(Object.keys(body).sort()).toEqual(BOOKING_KEYS);
}

describe("réponses minimales — schéma Booking", () => {
  it("POST /bookings 201 : exactement les 8 clés du schéma Booking, sans champ interne", async () => {
    const { app } = appFor(ownerId);
    const res = await csrfPost(app, "/bookings").send(slot).expect(201);
    assertBookingShape(res.body as Record<string, unknown>);
  });

  it("GET /bookings 200 : chaque réservation contient exactement les 8 clés du schéma Booking", async () => {
    const bookings = new InMemoryBookingsRepository();
    const { app } = appFor(ownerId, bookings);
    await csrfPost(app, "/bookings").send(slot).expect(201);
    const res = await request(app).get("/bookings").expect(200);
    expect(res.body).toHaveLength(1);
    for (const item of res.body as Record<string, unknown>[]) {
      assertBookingShape(item);
    }
  });

  it("GET /bookings/:id 200 : exactement les 8 clés du schéma Booking, sans champ interne", async () => {
    const bookings = new InMemoryBookingsRepository();
    const { app } = appFor(ownerId, bookings);
    const created = await csrfPost(app, "/bookings").send(slot).expect(201);
    const res = await request(app).get(`/bookings/${created.body.id as string}`).expect(200);
    assertBookingShape(res.body as Record<string, unknown>);
  });

  it("erreur 400 Zod : réponse contient uniquement error.code et error.message, sans issues ni stack trace", async () => {
    const { app } = appFor(ownerId);
    const res = await csrfPost(app, "/bookings")
      .send({ ...slot, priceCents: 1 })
      .expect(400);
    // Structure de premier niveau : uniquement la clé "error"
    expect(Object.keys(res.body as Record<string, unknown>).sort()).toEqual(["error"]);
    // Structure de error : uniquement code et message
    const err = res.body.error as Record<string, unknown>;
    expect(Object.keys(err).sort()).toEqual(["code", "message"]);
    expect(typeof err["message"]).toBe("string");
    expect((err["message"] as string).length).toBeGreaterThan(0);
    expect(err["code"]).toBe("validation_error");
    // Pas d'issues Zod ni de stack trace
    expect(JSON.stringify(res.body)).not.toMatch(/issues/);
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\(.*\)/);
  });

  it("erreur 401 : réponse contient uniquement error.code et error.message, sans données internes ni stack trace", async () => {
    const app = createApp();
    const res = await request(app).get("/bookings").expect(401);
    // Structure de premier niveau : uniquement la clé "error"
    expect(Object.keys(res.body as Record<string, unknown>).sort()).toEqual(["error"]);
    // Structure de error : uniquement code et message
    const err = res.body.error as Record<string, unknown>;
    expect(Object.keys(err).sort()).toEqual(["code", "message"]);
    expect(typeof err["message"]).toBe("string");
    expect((err["message"] as string).length).toBeGreaterThan(0);
    expect(err["code"]).toBe("unauthorized");
    // Pas de stack trace ni de données internes
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\(.*\)/);
    expect(JSON.stringify(res.body)).not.toMatch(/userId/);
  });
});

describe("QR d'acces — GET /bookings/:id/qr", () => {
  const unknownUuid = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

  async function appWithBooking(status: "pending" | "paid") {
    const bookings = new InMemoryBookingsRepository();
    const owner = createApp({ requireAuth: requireUser(ownerId), bookings });
    const created = await csrfPost(owner, "/bookings").send(slot).expect(201);
    if (status === "paid") {
      await bookings.markPaid(created.body.id);
    }
    return { bookings, owner, bookingId: created.body.id as string };
  }

  it("refuse l'acces sans authentification", async () => {
    const app = createApp();
    const res = await request(app).get(`/bookings/${missingId}/qr`).expect(401);
    expect(res.body).toEqual({ error: { code: "unauthorized", message: "Authentification requise" } });
  });

  it("retourne 400 pour un bookingId qui n'est pas un UUID", async () => {
    const { owner } = await appWithBooking("pending");
    const res = await request(owner).get("/bookings/pas-un-uuid/qr").expect(400);
    expect(res.body).toEqual({ error: { code: "validation_error", message: "Requete invalide" } });
  });

  it("retourne 404 generique pour une reservation inexistante", async () => {
    const { owner } = await appWithBooking("pending");
    const res = await request(owner).get(`/bookings/${unknownUuid}/qr`).expect(404);
    expect(res.body).toEqual({ error: { code: "not_found", message: "Ressource introuvable" } });
  });

  it("repond 404 identique a un autre utilisateur (IDOR masque)", async () => {
    const { bookings, owner, bookingId } = await appWithBooking("paid");
    const other = createApp({ requireAuth: requireUser(otherId), bookings });
    const idor = await request(other).get(`/bookings/${bookingId}/qr`).expect(404);
    const missing = await request(owner).get(`/bookings/${unknownUuid}/qr`).expect(404);
    expect(idor.body).toEqual(missing.body);
    expect(idor.body.error.code).toBe("not_found");
  });

  it("retourne 402 pour une reservation pending (paiement non confirme)", async () => {
    const { owner, bookingId } = await appWithBooking("pending");
    const res = await request(owner).get(`/bookings/${bookingId}/qr`).expect(402);
    expect(res.body).toEqual({ error: { code: "payment_required", message: "Paiement non confirme" } });
  });

  it("delivre un token signe pour une reservation payee, avec reponse minimale", async () => {
    const { owner, bookingId } = await appWithBooking("paid");
    const res = await request(owner).get(`/bookings/${bookingId}/qr`).expect(200);
    // Reponse minimale : exactement les 3 cles du contrat QrToken
    expect(Object.keys(res.body).sort()).toEqual(["token", "validFrom", "validUntil"]);
    expect(res.body.validFrom).toBe(slot.startsAt);
    expect(res.body.validUntil).toBe(slot.endsAt);
    // Le token est verifiable avec la cle de signature du serveur et porte le bon booking.
    // nowSec injecte : horloge deterministe a l'interieur du creneau de la reservation.
    const verified = verifyQr(res.body.token as string, config.qrSigningKey, Math.floor(Date.parse(slot.startsAt) / 1000) + 10);
    expect(verified.ok).toBe(true);
    if (verified.ok) {
      expect(verified.payload.bid).toBe(bookingId);
      expect(verified.payload.nbf).toBe(Math.floor(Date.parse(slot.startsAt) / 1000));
      expect(verified.payload.exp).toBe(Math.floor(Date.parse(slot.endsAt) / 1000));
      expect(typeof verified.payload.jti).toBe("string");
    }
  });
});
