import type { RequestHandler } from "express";
import request from "supertest";
import { createApp } from "../src/app";
import { InMemoryBookingsRepository } from "../src/repositories/bookings";
import { csrfPost } from "./helpers/csrf";

const spaceId = "11111111-1111-4111-8111-111111111111";
const unknownId = "33333333-3333-4333-8333-333333333333";
const date = "2026-12-15";
const slot = { spaceId, startsAt: "2026-12-15T09:00:00.000Z", endsAt: "2026-12-15T10:00:00.000Z" };

const testIdentity: RequestHandler = (req, _res, next) => {
  (req as typeof req & { userId: string }).userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  next();
};

describe("disponibilités et réservations", () => {
  it("actualise un créneau après réservation et annulation", async () => {
    const bookings = new InMemoryBookingsRepository();
    const app = createApp({ bookings, requireAuth: testIdentity });
    const availability = async () => {
      const response = await request(app).get(`/spaces/${spaceId}/availability`).query({ date }).expect(200);
      return response.body.find((item: { startsAt: string }) => item.startsAt === slot.startsAt);
    };
    expect(await availability()).toMatchObject({ available: true });
    // [TEST : CSRF] csrfPost ajoute le cookie et l'en-tête CSRF requis par csrfOnMutations global.
    const created = await csrfPost(app, "/bookings").send(slot).expect(201);
    expect(await availability()).toMatchObject({ available: false });
    await csrfPost(app, "/bookings").send(slot).expect(409);
    await bookings.cancel(created.body.id);
    expect(await availability()).toMatchObject({ available: true });
    await csrfPost(app, "/bookings").send(slot).expect(201);
  });

  it("isole les dates et les espaces", async () => {
    const app = createApp({ requireAuth: testIdentity });
    await csrfPost(app, "/bookings").send(slot).expect(201);
    const tomorrow = await request(app).get(`/spaces/${spaceId}/availability`).query({ date: "2026-12-16" }).expect(200);
    expect(tomorrow.body.every((item: { available: boolean }) => item.available)).toBe(true);
    const other = await request(app).get("/spaces/22222222-2222-4222-8222-222222222222/availability").query({ date }).expect(200);
    expect(other.body.every((item: { available: boolean }) => item.available)).toBe(true);
  });

  it("refuse les espaces inconnus et les dates invalides", async () => {
    const app = createApp();
    await request(app).get(`/spaces/${unknownId}/availability`).query({ date }).expect(404);
    await request(app).get(`/spaces/${spaceId}/availability`).query({ date: "2026-02-30" }).expect(400);
    await request(app).get("/spaces/incorrect/availability").query({ date }).expect(400);
  });

  it("refuse une réservation hors des horaires proposés", async () => {
    const app = createApp({ requireAuth: testIdentity });
    await csrfPost(app, "/bookings").send({
      ...slot, startsAt: "2026-12-15T17:00:00Z", endsAt: "2026-12-15T18:00:00Z",
    }).expect(400);
  });
});
