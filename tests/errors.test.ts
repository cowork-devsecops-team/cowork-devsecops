import request from "supertest";
import { createHmac, randomBytes } from "node:crypto";
import { createApp } from "../src/app";
import { createLogger } from "../src/logger";
import { db } from "../src/db";
import { SqlitePaymentsRepository } from "../src/repositories/payments";

// Correction du defaut trouve par ZAP (regle 90022) : un corps de requete invalide
// doit donner une erreur CLIENT (4xx), jamais une erreur serveur (500).
function capture() {
  const lines: string[] = [];
  const log = createLogger({ write: (line: string) => void lines.push(line) }, "info");
  return { log, raw: () => lines.join(""), entries: () => lines.map((l) => JSON.parse(l) as Record<string, unknown>) };
}

describe("corps de requete invalide (defaut trouve par ZAP)", () => {
  const webhookSecret = randomBytes(32).toString("hex");
  const app = createApp({ webhookSecret, payments: new SqlitePaymentsRepository(db) });
  const post = (body: string) => {
    const signature = createHmac("sha512", webhookSecret).update(body).digest("hex");
    return request(app).post("/payments/webhook")
      .set("Content-Type", "application/json")
      .set("X-Webhook-Signature-512", signature)
      .send(body);
  };

  it("JSON mal forme : 400, pas 500", async () => {
    const res = await post('{"a":');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: "invalid_request", message: "Corps webhook invalide" } });
  });

  it("JSON qui n'est pas un objet (ex. une chaine) : 400", async () => {
    const res = await post('"zaproxy"');
    expect(res.status).toBe(400);
  });

  it("corps trop gros (plus de 100 ko) : 413", async () => {
    const res = await post(`{"a":"${"x".repeat(200_000)}"}`);
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("payload_too_large");
  });

  it("ne renvoie jamais le detail de l'erreur au client", async () => {
    const res = await post('{"a":');
    expect(JSON.stringify(res.body)).not.toMatch(/SyntaxError|JSON\.parse|Unexpected/);
  });
});

describe("le corps brut d'une requete invalide n'arrive jamais dans les logs", () => {
  it("un mot de passe dans un JSON casse n'est pas journalise", async () => {
    const c = capture();
    await request(createApp({ logger: c.log }))
      .post("/auth/login")
      .set("Content-Type", "application/json")
      .send('{"email":"a@b.c","password":"motdepasse-tres-secret"');
    expect(c.raw()).not.toContain("motdepasse-tres-secret");
    expect(c.entries()[0].level).toBe("warn");
  });

  it("une vraie erreur serveur garde sa stack, mais pas le corps", async () => {
    const c = capture();
    const express = (await import("express")).default;
    const { requestLogger } = await import("../src/middleware/requestLogger");
    const { errorHandler } = await import("../src/middleware/errors");
    const app = express();
    app.use(requestLogger(c.log));
    app.get("/boom", () => {
      throw Object.assign(new Error("panne"), { body: "secret-dans-le-corps" });
    });
    app.use(errorHandler);
    await request(app).get("/boom");
    const [e] = c.entries();
    expect((e.err as { stack?: string }).stack).toContain("panne");
    expect(c.raw()).not.toContain("secret-dans-le-corps");
  });
});
