import request from "supertest";
import { createApp } from "../src/app";

const app = createApp();
const spaceId = "11111111-1111-4111-8111-111111111111";
const unknownId = "33333333-3333-4333-8333-333333333333";

describe("espaces", () => {
  it("liste les espaces avec leurs champs publics", async () => {
    const res = await request(app).get("/spaces").expect(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0]).toEqual({
      id: spaceId, name: "Bureau Atlas", kind: "desk", capacity: 1, hourlyRateCents: 2500, currency: "MAD",
    });
  });

  it("renvoie les créneaux horaires du jour demandé", async () => {
    const res = await request(app).get(`/spaces/${spaceId}/availability`).query({ date: "2026-12-15" }).expect(200);
    expect(res.body).toHaveLength(8);
    expect(res.body[0]).toEqual({
      startsAt: "2026-12-15T09:00:00.000Z", endsAt: "2026-12-15T10:00:00.000Z", available: true,
    });
  });

  it.each([
    ["/spaces?extra=1"],
    ["/spaces/invalide/availability?date=2026-12-15"],
    [`/spaces/${spaceId}/availability`],
    [`/spaces/${spaceId}/availability?date=2026-02-30`],
    [`/spaces/${spaceId}/availability?date=2026-12-15&extra=1`],
  ])("refuse une requête invalide %s", async (url) => {
    const res = await request(app).get(url).expect(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("renvoie 404 pour un espace inconnu", async () => {
    const res = await request(app).get(`/spaces/${unknownId}/availability`).query({ date: "2026-12-15" }).expect(404);
    expect(res.body.error.code).toBe("not_found");
  });
});

// Clés exactes attendues par le contrat OpenAPI.
const SPACE_KEYS = ["id", "name", "kind", "capacity", "hourlyRateCents", "currency"].sort();
const SLOT_KEYS  = ["available", "endsAt", "startsAt"].sort(); // déjà triées

describe("réponses minimales — schémas Space et Slot", () => {
  it("GET /spaces : chaque espace contient exactement les 6 clés du schéma Space, sans champ interne", async () => {
    const res = await request(app).get("/spaces").expect(200);
    expect(res.body.length).toBeGreaterThan(0);
    for (const item of res.body as Record<string, unknown>[]) {
      expect(Object.keys(item).sort()).toEqual(SPACE_KEYS);
    }
  });

  it("GET /spaces/:id/availability : chaque créneau contient exactement startsAt, endsAt et available", async () => {
    const res = await request(app)
      .get(`/spaces/${spaceId}/availability`)
      .query({ date: "2026-12-15" })
      .expect(200);
    expect(res.body.length).toBeGreaterThan(0);
    for (const item of res.body as Record<string, unknown>[]) {
      expect(Object.keys(item).sort()).toEqual(SLOT_KEYS);
    }
  });
});
