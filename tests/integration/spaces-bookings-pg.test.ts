/**
 * PostgreSQL integration tests for Spaces, Availability, Bookings and QR.
 * The shared ephemeral database is initialized by integration/setup.ts using
 * the official schema and role script.
 */

import type { Request, RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import request from "supertest";
import { csrfPost } from "../helpers/csrf";
import { Pool, type PoolClient } from "pg";
import { createApp } from "../../src/app";
import { PgBookingsRepository } from "../../src/repositories/pg-bookings";
import { PgScanStore } from "../../src/repositories/qr-scan";
import { PgSpacesRepository } from "../../src/repositories/pg-spaces";

const OWNER_ID = "55555555-5555-4555-8555-555555555555";
const OTHER_ID = "66666666-6666-4666-8666-666666666666";
const SPACE_ID = randomUUID();
const DATE = "2042-06-15";
const DATABASE_URL = readDatabaseUrl();
const maybeDescribe = DATABASE_URL ? describe : describe.skip;

if (!DATABASE_URL) {
  console.warn(
    "[integration] skipped : lancer npm run test:integration pour exécuter " +
      "les tests PostgreSQL Spaces/Availability/Bookings.",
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

function appFor(userId: string, nowSeconds?: number) {
  return createApp({
    spaces,
    bookings,
    scanStore,
    requireAuth: asUser(userId),
    requireManager: (_req, _res, next) => next(),
    qrNowSeconds: nowSeconds === undefined ? undefined : () => nowSeconds,
  });
}

maybeDescribe("PostgreSQL Spaces, Availability, Bookings et QR", () => {
  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL as string });
    spaces = new PgSpacesRepository(pool);
    bookings = new PgBookingsRepository(pool);
    scanStore = new PgScanStore(pool);

    await pool.query(
      `INSERT INTO spaces (id, name, capacity, price_per_hour_cents)
       VALUES ($1::uuid, $2, $3, $4)`,
      [SPACE_ID, "Integration booking room", 6, 2750],
    );
    await pool.query(
      `INSERT INTO availabilities (space_id, starts_at, ends_at)
       VALUES ($1::uuid, $2, $3), ($1::uuid, $4, $5)`,
      [
        SPACE_ID,
        `${DATE}T09:00:00.000Z`,
        `${DATE}T12:00:00.000Z`,
        `${DATE}T13:00:00.000Z`,
        `${DATE}T17:00:00.000Z`,
      ],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  it("lit les espaces et les plages de disponibilité depuis PostgreSQL", async () => {
    const app = appFor(OWNER_ID);
    const list = await request(app).get("/spaces").expect(200);
    expect(list.body).toContainEqual({
      id: SPACE_ID,
      name: "Integration booking room",
      kind: "meeting_room",
      capacity: 6,
      hourlyRateCents: 2750,
      currency: "MAD",
    });

    const availability = await request(app)
      .get(`/spaces/${SPACE_ID}/availability`)
      .query({ date: DATE })
      .expect(200);
    expect(availability.body).toHaveLength(7);
    expect(availability.body.find((item: { startsAt: string }) => item.startsAt === at(9)))
      .toMatchObject({ available: true });
    expect(availability.body.some((item: { startsAt: string }) => item.startsAt === at(12))).toBe(false);

    const nextDay = await request(app)
      .get(`/spaces/${SPACE_ID}/availability`)
      .query({ date: "2042-06-16" })
      .expect(200);
    expect(nextDay.body).toEqual([]);
  });

  it("persiste les réservations, calcule le prix depuis SQL et conserve l'isolation IDOR", async () => {
    const ownerApp = appFor(OWNER_ID);
    const otherApp = appFor(OTHER_ID);
    const created = await csrfPost(ownerApp, "/bookings").send(slot(9)).expect(201);
    expect(created.body).toMatchObject({
      spaceId: SPACE_ID,
      userId: OWNER_ID,
      startsAt: at(9),
      endsAt: at(10),
      priceCents: 2750,
      currency: "MAD",
      status: "pending",
    });

    const own = await request(ownerApp).get(`/bookings/${created.body.id as string}`).expect(200);
    expect(own.body).toEqual(created.body);
    const hidden = await request(otherApp).get(`/bookings/${created.body.id as string}`).expect(404);
    const missing = await request(otherApp)
      .get("/bookings/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee")
      .expect(404);
    expect(hidden.body).toEqual(missing.body);
    expect((await request(otherApp).get("/bookings").expect(200)).body).toEqual([]);
    expect((await request(ownerApp).get("/bookings").expect(200)).body).toContainEqual(created.body);

    await csrfPost(ownerApp, "/bookings").send(slot(9)).expect(409);
    const availability = await request(ownerApp)
      .get(`/spaces/${SPACE_ID}/availability`)
      .query({ date: DATE })
      .expect(200);
    expect(availability.body.find((item: { startsAt: string }) => item.startsAt === at(9)))
      .toMatchObject({ available: false });
  });

  it("utilise no_double_booking pour arbitrer deux insertions concurrentes", async () => {
    const responses = await Promise.all([
      csrfPost(appFor(OWNER_ID), "/bookings").send(slot(10)),
      csrfPost(appFor(OTHER_ID), "/bookings").send(slot(10)),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);

    const persisted = await pool.query<{ count: number }>(
      `SELECT count(*)::int AS count
       FROM bookings
       WHERE space_id = $1::uuid
         AND starts_at = $2
         AND ends_at = $3`,
      [SPACE_ID, at(10), at(11)],
    );
    expect(persisted.rows[0]?.count).toBe(1);
  });

  it("respecte la clé étrangère user_id et annule la transaction en cas d'échec", async () => {
    const space = await spaces.findById(SPACE_ID);
    if (!space) throw new Error("Espace de test absent");

    await expect(bookings.create({
      space,
      userId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      startsAt: new Date(at(14)),
      endsAt: new Date(at(15)),
    })).rejects.toMatchObject({ code: "23503" });

    const valid = await bookings.create({
      space,
      userId: OWNER_ID,
      startsAt: new Date(at(14)),
      endsAt: new Date(at(15)),
    });
    expect(valid?.status).toBe("pending");
  });

  it("retire du pool le client dont le rollback a échoué", async () => {
    const isolatedPool = new Pool({ connectionString: DATABASE_URL as string, max: 1 });
    let replacement: PoolClient | undefined;
    try {
      const failedClient = await isolatedPool.connect();
      const originalError = Object.assign(new Error("booking insert failed"), { code: "23503" });
      const rollbackError = new Error("simulated rollback failure");
      const responses: unknown[] = [
        {},
        { rows: [{ id: "availability-id" }], rowCount: 1 },
        originalError,
        rollbackError,
      ];
      const query = jest.fn().mockImplementation(async () => {
        const response = responses.shift();
        if (response instanceof Error) throw response;
        return response;
      });
      const release = jest.fn(failedClient.release.bind(failedClient));
      const client = { query, release } as unknown as PoolClient;
      const repositoryPool = {
        connect: jest.fn().mockResolvedValue(client),
      } as unknown as Pool;
      const repository = new PgBookingsRepository(repositoryPool);
      const space = await spaces.findById(SPACE_ID);
      if (!space) throw new Error("Espace de test absent");

      let thrown: unknown;
      try {
        await repository.create({
          space,
          userId: OWNER_ID,
          startsAt: new Date(at(15)),
          endsAt: new Date(at(16)),
        });
      } catch (error) {
        thrown = error;
      }

      expect(thrown).toBeInstanceOf(AggregateError);
      expect((thrown as AggregateError).errors).toEqual([originalError, rollbackError]);
      expect(release).toHaveBeenCalledTimes(1);
      expect(release).toHaveBeenCalledWith(rollbackError);

      replacement = await isolatedPool.connect();
      expect(replacement).not.toBe(failedClient);
      expect((await replacement.query("SELECT 1")).rowCount).toBe(1);
    } finally {
      replacement?.release();
      await isolatedPool.end();
    }
  });

  it("refuse un créneau hors disponibilité et permet de réutiliser un créneau annulé", async () => {
    const app = appFor(OWNER_ID);
    const unavailable = await csrfPost(app, "/bookings").send(slot(12)).expect(409);
    expect(unavailable.body).toEqual({
      error: { code: "conflict", message: "Créneau indisponible" },
    });

    const created = await csrfPost(app, "/bookings").send(slot(13)).expect(201);
    const cancelled = await bookings.cancel(created.body.id as string);
    expect(cancelled?.status).toBe("cancelled");
    expect(await bookings.isReserved(SPACE_ID, new Date(at(13)), new Date(at(14)))).toBe(false);
    await csrfPost(app, "/bookings").send(slot(13)).expect(201);
  });

  it("crée une réservation payée, délivre son QR et refuse le rejeu dans le même PostgreSQL", async () => {
    const nowSeconds = Math.floor(Date.parse(`${DATE}T11:15:00.000Z`) / 1000);
    const app = appFor(OWNER_ID, nowSeconds);
    const created = await csrfPost(app, "/bookings").send(slot(11)).expect(201);
    expect((await bookings.markPaid(created.body.id as string))?.status).toBe("paid");
    expect(await bookings.markPaid(created.body.id as string)).toBeUndefined();

    const issued = await request(app).get(`/bookings/${created.body.id as string}/qr`).expect(200);
    const firstUse = await csrfPost(app, "/qr/verify").send({ token: issued.body.token }).expect(200);
    expect(firstUse.body).toEqual({ valid: true, bookingId: created.body.id });

    const replay = await csrfPost(app, "/qr/verify").send({ token: issued.body.token }).expect(200);
    expect(replay.body).toEqual({ valid: false, reason: "already_used" });

    const stored = await pool.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM qr_scans WHERE booking_id = $1::uuid",
      [created.body.id],
    );
    expect(stored.rows[0]?.count).toBe(1);
  });
});
