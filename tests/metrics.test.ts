import express from "express";
import request from "supertest";
import { createApp } from "../src/app";
import { createMetricsRouter } from "../src/metrics";

const app = createApp();

describe("metriques Prometheus (GET /metrics)", () => {
  it("repond au format texte de Prometheus", async () => {
    const res = await request(app).get("/metrics");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/plain/);
    expect(res.text).toContain("# TYPE cowork_http_requests_total counter");
    expect(res.text).toContain("cowork_process_cpu_seconds_total");
  });

  it("compte les requetes par methode, route et statut", async () => {
    await request(app).get("/health");
    const res = await request(app).get("/metrics");
    expect(res.text).toMatch(/cowork_http_requests_total\{method="GET",route="\/health",status="200"\} \d+/);
    expect(res.text).toContain("cowork_http_request_duration_seconds_bucket");
  });

  it("n'ecrit jamais le chemin reel d'une route inconnue (pas d'identifiant dans les metriques)", async () => {
    await request(app).get("/inexistant/id-tres-unique-123");
    const res = await request(app).get("/metrics");
    expect(res.text).toMatch(/route="unmatched",status="404"/);
    expect(res.text).not.toContain("id-tres-unique-123");
  });
});

describe("protection de /metrics par jeton", () => {
  const token = "t".repeat(40);
  const protectedApp = express();
  protectedApp.use("/metrics", createMetricsRouter(token));

  it("refuse sans jeton (401)", async () => {
    const res = await request(protectedApp).get("/metrics");
    expect(res.status).toBe(401);
    expect(res.text).not.toContain("cowork_");
  });

  it("refuse un mauvais jeton (401)", async () => {
    const res = await request(protectedApp).get("/metrics").set("Authorization", `Bearer ${"x".repeat(40)}`);
    expect(res.status).toBe(401);
  });

  it("accepte le bon jeton (200)", async () => {
    const res = await request(protectedApp).get("/metrics").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain("cowork_http_requests_total");
  });
});
