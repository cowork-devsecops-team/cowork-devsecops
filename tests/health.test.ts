import request from "supertest";
import { createApp } from "../src/app";

const app = createApp();

describe("securite de base de l'API", () => {
  it("GET /health repond 200", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("ne revele pas la technologie (x-powered-by absent)", async () => {
    const res = await request(app).get("/health");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("envoie les en-tetes de securite Helmet", async () => {
    const res = await request(app).get("/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["strict-transport-security"]).toBeDefined();
  });

  it("n'autorise pas une origine inconnue (CORS)", async () => {
    const res = await request(app).get("/health").set("Origin", "http://evil.example");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("route inconnue : 404 JSON sans stack trace", async () => {
    const res = await request(app).get("/nimporte-quoi");
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\(.*\)/);
  });

  it("JSON malformé : 400 avec code invalid_request sans stack trace", async () => {
    const res = await request(app)
      .post("/bookings")
      .set("Content-Type", "application/json")
      .send("{invalid json}");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: "invalid_request", message: "Requete invalide" } });
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\(.*\)/);
  });
});

describe("limitation du nombre de requetes (rate limiting)", () => {
  it("repond 429 quand une meme IP depasse la limite par minute", async () => {
    const limited = createApp({ rateLimitMax: 3 });
    for (let i = 0; i < 3; i++) {
      expect((await request(limited).get("/health")).status).toBe(200);
    }
    const res = await request(limited).get("/health");
    expect(res.status).toBe(429);
    expect(res.headers["ratelimit-limit"]).toBeDefined();
  });
});
