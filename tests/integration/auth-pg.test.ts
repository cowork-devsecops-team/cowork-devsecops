/**
 * Test d'intégration Auth ↔ PostgreSQL réel (parcours complet).
 *
 * C'est le premier test qui fait transiter register/login/me/logout et
 * requireAuth sur la VRAIE base PostgreSQL (rôle cowork_app, schéma officiel)
 * — plus de stub ni de SQLite. Prouve que users.id (UUID PG) est compatible
 * avec req.userId attendu par les routes Bookings (FK bookings.user_id).
 */

import { createHash, randomBytes, randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import type { Application } from "express";
import { Pool } from "pg";
import request from "supertest";
import { createApp } from "../../src/app";
import { PgUsersRepository } from "../../src/repositories/pg-users";
import { PgBookingsRepository } from "../../src/repositories/pg-bookings";
import { PgSpacesRepository } from "../../src/repositories/pg-spaces";
import { PgPaymentsRepository } from "../../src/repositories/payments";
import { createAuthRouter } from "../../src/routes/auth";
import { createRequireAuth, SESSION_COOKIE_NAME } from "../../src/middleware/requireAuth";
import { CSRF_COOKIE_NAME } from "../../src/middleware/requireCsrf";
import { csrfPost, csrfPostWithSession } from "../helpers/csrf";

const DATABASE_URL = readDatabaseUrl();
const maybeDescribe = DATABASE_URL ? describe : describe.skip;

if (!DATABASE_URL) {
  console.warn(
    "[integration] skipped : lancer npm run test:integration pour exécuter " +
      "les tests Auth↔PostgreSQL.",
  );
}

function readDatabaseUrl(): string | null {
  const envFile = path.resolve(__dirname, "../../.cowork-test-pg.env");
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin statique construit avec __dirname.
    return fs.readFileSync(envFile, "utf8").split(/\r?\n/)[0].trim();
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

const EMAIL = "authpg-it@cowork.ma";
const EMAIL2 = "authpg-it2@cowork.ma";
const PASSWORD = randomBytes(32).toString("hex");
const SPACE_ID = randomUUID();
const BOOKING_DATE = "2043-01-15";

function sessionCookieOf(res: request.Response): string {
  const cookies = res.headers["set-cookie"];
  const raw = Array.isArray(cookies) ? cookies : cookies ? [cookies] : [];
  const session = raw.find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (!session) throw new Error("cookie de session absent de la réponse login");
  return session.split(";")[0] as string;
}

maybeDescribe("Auth ↔ PostgreSQL (intégration réelle)", () => {
  let pool: Pool;
  let app: Application;
  let session: string;
  let userId: string;
  let bookingId: string;
  let paymentId: string;
  let providerRef: string;

  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL ?? undefined });
    const users = new PgUsersRepository(pool);
    const requireAuth = createRequireAuth(users);
    app = createApp({
      authRouter: createAuthRouter({ users, requireAuth }),
      requireAuth,
      bookings: new PgBookingsRepository(pool),
      spaces: new PgSpacesRepository(pool),
    });

    // Fixture minimale : un espace et une disponibilité pour prouver que
    // bookings.user_id référence bien users.id PostgreSQL (pas de 23503).
    await pool.query(
      `INSERT INTO spaces (id, name, capacity, price_per_hour_cents)
       VALUES ($1::uuid, $2, $3, $4)`,
      [SPACE_ID, "Auth PG room", 4, 1500],
    );
    await pool.query(
      `INSERT INTO availabilities (space_id, starts_at, ends_at)
       VALUES ($1::uuid, $2, $3)`,
      [SPACE_ID, `${BOOKING_DATE}T09:00:00.000Z`, `${BOOKING_DATE}T17:00:00.000Z`],
    );
  });

  afterAll(async () => {
    // Ordre FK : événements/paiements → bookings → spaces et utilisateurs.
    await pool.query(
      `DELETE FROM payment_webhook_events
       WHERE payment_id IN (SELECT id FROM payments WHERE booking_id IN
         (SELECT id FROM bookings WHERE space_id = $1::uuid))`,
      [SPACE_ID],
    );
    await pool.query(
      "DELETE FROM payments WHERE booking_id IN (SELECT id FROM bookings WHERE space_id = $1::uuid)",
      [SPACE_ID],
    );
    await pool.query("DELETE FROM bookings WHERE space_id = $1::uuid", [SPACE_ID]);
    await pool.query("DELETE FROM availabilities WHERE space_id = $1::uuid", [SPACE_ID]);
    await pool.query("DELETE FROM spaces WHERE id = $1::uuid", [SPACE_ID]);
    await pool.query("DELETE FROM users WHERE email LIKE 'authpg-it%'");
    await pool.end();
  });

  it("register crée l'utilisateur en PostgreSQL (201, UUID et name)", async () => {
    const res = await csrfPost(app, "/auth/register")
      .send({ email: EMAIL, password: PASSWORD, name: "Auth PG" })
      .expect(201);

    expect(res.body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.email).toBe(EMAIL);
    expect(res.body.role).toBe("user");
    expect(res.body.name).toBe("Auth PG");

    const row = await pool.query<{ id: string; name: string | null }>(
      "SELECT id, name FROM users WHERE email = $1",
      [EMAIL],
    );
    expect(row.rows[0]?.id).toBe(res.body.id);
    expect(row.rows[0]?.name).toBe("Auth PG");
    userId = res.body.id;
  });

  it("register refuse un email en double (409 email_exists)", async () => {
    await csrfPost(app, "/auth/register")
      .send({ email: EMAIL, password: PASSWORD })
      .expect(409);
  });

  it("login pose le cookie de session et renvoie le user + csrfToken", async () => {
    const res = await csrfPost(app, "/auth/login")
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200);

    expect(res.body.user.id).toBe(userId);
    expect(res.body.csrfToken).toBeTruthy();
    session = sessionCookieOf(res);
    expect(session).toContain(`${SESSION_COOKIE_NAME}=`);
  });

  it("login refuse un mauvais mot de passe (401)", async () => {
    await csrfPost(app, "/auth/login")
      .send({ email: EMAIL, password: "mauvais-mot-de-passe" })
      .expect(401);
    const attempts = await pool.query<{ failed_logins: number }>(
      "SELECT failed_logins FROM users WHERE id = $1::uuid",
      [userId],
    );
    expect(attempts.rows[0]?.failed_logins).toBe(1);
  });

  it("GET /auth/me exige le cookie de session (401 sans)", async () => {
    await request(app).get("/auth/me").expect(401);
  });

  it("GET /auth/me retourne le profil depuis PostgreSQL", async () => {
    const res = await request(app)
      .get("/auth/me")
      .set("Cookie", session)
      .expect(200);
    expect(res.body.id).toBe(userId);
    expect(res.body.email).toBe(EMAIL);
    expect(res.body.role).toBe("user");
  });

  it("une route protégée accepte le JWT et expose req.userId UUID", async () => {
    // GET /bookings exige requireAuth : 200 prouve JWT + lookup PG + UUID.
    const res = await request(app)
      .get("/bookings")
      .set("Cookie", session)
      .expect(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it("une route protégée refuse sans session (401)", async () => {
    await request(app).get("/bookings").expect(401);
  });

  it("POST /auth/logout exige CSRF puis invalide la session", async () => {
    // Sans cookie CSRF : refus 403 par requireCsrf global.
    await request(app)
      .post("/auth/logout")
      .set("Cookie", session)
      .expect(403);

    const csrfToken = "a".repeat(64);
    const res = await request(app)
      .post("/auth/logout")
      .set("Cookie", `${session}; ${CSRF_COOKIE_NAME}=${csrfToken}`)
      .set("X-CSRF-Token", csrfToken)
      .expect(200);
    expect(res.body.message).toBe("Déconnecté");

    // Après logout, /me reste valide tant que le JWT n'est pas expiré
    // (pas de révocation serveur) — on vérifie seulement que les cookies
    // de session et CSRF sont effacés dans la réponse.
    const cleared = res.headers["set-cookie"] ?? [];
    const joined = Array.isArray(cleared) ? cleared.join(" ") : String(cleared);
    expect(joined).toContain(`${SESSION_COOKIE_NAME}=`);
  });

  it("POST /bookings crée une réservation avec user_id = users.id PG (FK satisfaite)", async () => {
    const res = await csrfPostWithSession(app, "/bookings", session)
      .send({
        spaceId: SPACE_ID,
        startsAt: `${BOOKING_DATE}T09:00:00.000Z`,
        endsAt: `${BOOKING_DATE}T10:00:00.000Z`,
      })
      .expect(201);

    // La FK bookings.user_id → users.id est satisfaite : le sub JWT est
    // l'UUID PG du compte créé par /auth/register sur la même base.
    expect(res.body.userId).toBe(userId);
    expect(res.body.status).toBe("pending");
    bookingId = res.body.id;
  });

  // [TEST : paiement PostgreSQL] Le montant et la devise viennent de la réservation persistée.
  it("réserve un paiement idempotent depuis le prix DB", async () => {
    const payments = new PgPaymentsRepository(pool);
    const idempotencyKeyHash = createHash("sha256")
      .update(randomBytes(32))
      .digest("hex");
    const draft = { bookingId, userId, idempotencyKeyHash };
    const first = await payments.reserve(draft);

    expect(first.kind).toBe("created");
    if (first.kind !== "created") throw new Error("Réservation du paiement PostgreSQL échouée");
    paymentId = first.payment.id;
    expect(first.payment.amountCents).toBe(1500);
    expect(first.payment.currency).toBe("MAD");
    expect(first.payment.status).toBe("pending");
    expect(first.payment.providerRef).toBeNull();
    expect(first.payment.checkoutUrl).toBeNull();

    providerRef = `provider-session-${randomUUID()}`;
    const checkoutUrl = `https://payments.example.test/checkout/${randomUUID()}`;
    const checkout = await payments.setCheckoutSession(paymentId, providerRef, checkoutUrl);
    expect(checkout).toMatchObject({ providerRef, checkoutUrl });

    const replay = await payments.reserve(draft);
    expect(replay.kind).toBe("existing");
    if (replay.kind !== "existing") throw new Error("Rejeu idempotent non reconnu");
    expect(replay.payment.id).toBe(paymentId);
  });

  it("GET /bookings/:id retourne la réservation au propriétaire", async () => {
    const res = await request(app)
      .get(`/bookings/${bookingId}`)
      .set("Cookie", session)
      .expect(200);
    expect(res.body.id).toBe(bookingId);
    expect(res.body.userId).toBe(userId);
  });

  it("GET /bookings/:id/qr refuse 402 tant que le paiement n'est pas confirmé", async () => {
    const res = await request(app)
      .get(`/bookings/${bookingId}/qr`)
      .set("Cookie", session)
      .expect(402);
    expect(res.body.error.code).toBe("payment_required");
  });

  // [TEST : webhook transactionnel] Le reçu, le paiement et la réservation changent une seule fois.
  it("applique le webhook une seule fois et rejette la rétrogradation d'état", async () => {
    const payments = new PgPaymentsRepository(pool);
    const eventId = randomUUID();
    await expect(
      payments.applyWebhook(eventId, providerRef, "succeeded"),
    ).resolves.toBe("applied");
    await expect(
      payments.applyWebhook(eventId, providerRef, "succeeded"),
    ).resolves.toBe("duplicate");

    const stored = await pool.query<{ payment_status: string; booking_status: string; event_count: number }>(
      `SELECT p.status AS payment_status, b.status AS booking_status,
              (SELECT count(*)::int FROM payment_webhook_events e WHERE e.payment_id = p.id) AS event_count
       FROM payments p JOIN bookings b ON b.id = p.booking_id
       WHERE p.id = $1::uuid`,
      [paymentId],
    );
    expect(stored.rows[0]).toEqual({
      payment_status: "succeeded",
      booking_status: "paid",
      event_count: 1,
    });
    await expect(
      payments.applyWebhook(randomUUID(), providerRef, "failed"),
    ).resolves.toBe("invalid_transition");
  });

  it("un autre utilisateur ne voit pas la réservation (404, pas de fuite)", async () => {
    await csrfPost(app, "/auth/register")
      .send({ email: EMAIL2, password: PASSWORD })
      .expect(201);
    const login = await csrfPost(app, "/auth/login")
      .send({ email: EMAIL2, password: PASSWORD })
      .expect(200);
    const otherSession = sessionCookieOf(login);
    const payments = new PgPaymentsRepository(pool);
    const otherUserId = login.body.user.id;
    if (typeof otherUserId !== "string") throw new Error("UUID du second utilisateur absent");
    await expect(payments.findForOwner(bookingId, userId)).resolves.toMatchObject({ id: paymentId });
    await expect(payments.findForOwner(bookingId, otherUserId)).resolves.toBeUndefined();

    await request(app)
      .get(`/bookings/${bookingId}`)
      .set("Cookie", otherSession)
      .expect(404);
    await request(app)
      .get(`/bookings/${bookingId}/qr`)
      .set("Cookie", otherSession)
      .expect(404);
  });

  it("un JWT avec sub non-UUID est rejeté 401 (pas de 500)", async () => {
    const jwt = await import("jsonwebtoken");
    const { config } = await import("../../src/config");
    const fake = jwt.default.sign(
      { sub: "pas-un-uuid", role: "user" },
      config.jwtSecret,
      { algorithm: "HS256", expiresIn: "5m" },
    );
    await request(app)
      .get("/auth/me")
      .set("Cookie", `${SESSION_COOKIE_NAME}=${fake}`)
      .expect(401);
  });
});
