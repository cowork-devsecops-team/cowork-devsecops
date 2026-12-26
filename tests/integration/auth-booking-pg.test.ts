/**
 * PostgreSQL integration tests — frontières d'authentification et d'autorisation.
 *
 * Périmètre volontairement réduit : ce fichier ne rejoue PAS le parcours
 * Booking → QR déjà couvert par spaces-bookings-pg.test.ts. Il vérifie
 * uniquement les frontières fail-closed sur les VRAIS repositories
 * PostgreSQL, avec des middlewares requireAuth/requireManager de test
 * injectés via AppDependencies (aucun code de production modifié) :
 *
 *  1. Sans requireAuth : 401 sur /bookings et /qr/verify, aucune écriture.
 *  2. requireManager refusant : 403 sur /qr/verify, aucune ligne qr_scans.
 *  3. requireManager autorisant : scan 200 puis rejeu already_used.
 *  4. req.userId malformé (non UUID) : 401 sur /bookings.
 *
 * Les stubs simulent l'interface attendue du rôle A (poser req.userId UUID
 * ou répondre 401/403) ; ils ne prouvent ni JWT, ni cookie, ni rôles réels.
 */

import type { Request, RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import request from "supertest";
import { csrfPost } from "../helpers/csrf";
import { Pool } from "pg";
import { createApp } from "../../src/app";
import { PgBookingsRepository } from "../../src/repositories/pg-bookings";
import { PgScanStore } from "../../src/repositories/qr-scan";
import { PgSpacesRepository } from "../../src/repositories/pg-spaces";

const OWNER_ID = "55555555-5555-4555-8555-555555555555";
const SPACE_ID = randomUUID();
const DATE = "2043-01-15";
const DATABASE_URL = readDatabaseUrl();
const maybeDescribe = DATABASE_URL ? describe : describe.skip;

if (!DATABASE_URL) {
  console.warn(
    "[integration] skipped : lancer npm run test:integration pour exécuter " +
      "les tests PostgreSQL des frontières auth.",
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

function asUser(userId: string): RequestHandler {
  return (req: Request, _res, next) => {
    (req as Request & { userId: string }).userId = userId;
    next();
  };
}

const managerAllow: RequestHandler = (_req, _res, next) => next();
const managerDeny: RequestHandler = (_req, res) => {
  res.status(403).json({ error: { code: "forbidden", message: "Accès refusé" } });
};

function at(hour: number): string {
  return `${DATE}T${String(hour).padStart(2, "0")}:00:00.000Z`;
}

function slot(hour: number) {
  return {
    spaceId: SPACE_ID,
    startsAt: at(hour),
    endsAt: at(hour + 1),
  };
}

let pool: Pool;
let spaces: PgSpacesRepository;
let bookings: PgBookingsRepository;
let scanStore: PgScanStore;

function appWith(deps: {
  requireAuth?: RequestHandler;
  requireManager?: RequestHandler;
  nowSeconds?: number;
}) {
  return createApp({
    spaces,
    bookings,
    scanStore,
    qrNowSeconds: deps.nowSeconds === undefined ? undefined : () => deps.nowSeconds as number,
    requireAuth: deps.requireAuth,
    requireManager: deps.requireManager,
  });
}

async function countBookings(): Promise<number> {
  const result = await pool.query<{ count: number }>(
    "SELECT count(*)::int AS count FROM bookings WHERE space_id = $1::uuid",
    [SPACE_ID],
  );
  return result.rows[0]?.count ?? 0;
}

async function countScans(bookingId: string): Promise<number> {
  const result = await pool.query<{ count: number }>(
    "SELECT count(*)::int AS count FROM qr_scans WHERE booking_id = $1::uuid",
    [bookingId],
  );
  return result.rows[0]?.count ?? 0;
}

/** Crée une réservation payée via l'API puis l'API QR, comme le ferait le parcours nominal. */
async function createPaidBookingWithQr(hour: number): Promise<{ bookingId: string; token: string }> {
  const app = appWith({ requireAuth: asUser(OWNER_ID) });
  const created = await csrfPost(app, "/bookings").send(slot(hour)).expect(201);
  const bookingId = created.body.id as string;
  await bookings.markPaid(bookingId);
  const issued = await request(app).get(`/bookings/${bookingId}/qr`).expect(200);
  return { bookingId, token: issued.body.token as string };
}

maybeDescribe("PostgreSQL — frontières auth/manager (stubs de middleware)", () => {
  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL as string });
    spaces = new PgSpacesRepository(pool);
    bookings = new PgBookingsRepository(pool);
    scanStore = new PgScanStore(pool);

    await pool.query(
      `INSERT INTO spaces (id, name, capacity, price_per_hour_cents)
       VALUES ($1::uuid, $2, $3, $4)`,
      [SPACE_ID, "Auth boundary room", 4, 1500],
    );
    await pool.query(
      `INSERT INTO availabilities (space_id, starts_at, ends_at)
       VALUES ($1::uuid, $2, $3), ($1::uuid, $4, $5)`,
      [SPACE_ID, `${DATE}T09:00:00.000Z`, `${DATE}T12:00:00.000Z`, `${DATE}T13:00:00.000Z`, `${DATE}T17:00:00.000Z`],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  it("refuse 401 sans requireAuth et n'écrit rien en base", async () => {
    const app = appWith({});
    const before = await countBookings();

    const created = await csrfPost(app, "/bookings").send(slot(9)).expect(401);
    expect(created.body).toEqual({
      error: { code: "unauthorized", message: "Authentification requise" },
    });
    await request(app).get("/bookings").expect(401);
    await csrfPost(app, "/qr/verify").send({ token: "peu-importe" }).expect(401);

    expect(await countBookings()).toBe(before);
    const availability = await request(app)
      .get(`/spaces/${SPACE_ID}/availability`)
      .query({ date: DATE })
      .expect(200);
    expect(availability.body.find((item: { startsAt: string }) => item.startsAt === at(9)))
      .toMatchObject({ available: true });
  });

  it("refuse 403 à un non-manager sur /qr/verify sans consommer le jeton", async () => {
    const { bookingId, token } = await createPaidBookingWithQr(10);
    const app = appWith({ requireAuth: asUser(OWNER_ID), requireManager: managerDeny });

    const denied = await csrfPost(app, "/qr/verify").send({ token }).expect(403);
    expect(denied.body).toEqual({ error: { code: "forbidden", message: "Accès refusé" } });
    expect(await countScans(bookingId)).toBe(0);
  });

  it("accepte le scan manager puis refuse le rejeu already_used", async () => {
    const { bookingId, token } = await createPaidBookingWithQr(11);
    // Le QR n'est valide qu'entre startsAt et endsAt (2043) : on injecte
    // l'horloge de vérification comme le fait la suite existante.
    const nowSeconds = Math.floor(Date.parse(`${DATE}T11:30:00.000Z`) / 1000);
    const app = appWith({ requireAuth: asUser(OWNER_ID), requireManager: managerAllow, nowSeconds });

    const first = await csrfPost(app, "/qr/verify").send({ token }).expect(200);
    expect(first.body).toEqual({ valid: true, bookingId });

    const replay = await csrfPost(app, "/qr/verify").send({ token }).expect(200);
    expect(replay.body).toEqual({ valid: false, reason: "already_used" });
    expect(await countScans(bookingId)).toBe(1);
  });

  it("refuse 401 quand requireAuth pose un userId qui n'est pas un UUID", async () => {
    const before = await countBookings();
    const app = appWith({ requireAuth: asUser("pas-un-uuid") });

    const res = await csrfPost(app, "/bookings").send(slot(14)).expect(401);
    expect(res.body).toEqual({
      error: { code: "unauthorized", message: "Authentification requise" },
    });
    expect(await countBookings()).toBe(before);
  });
});
