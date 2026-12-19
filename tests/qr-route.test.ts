import type { RequestHandler } from "express";
import request from "supertest";
import { createApp } from "../src/app";
import { config } from "../src/config";
import { signQr } from "../src/services/qr";

const KEY = config.qrSigningKey;
const managerId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const bookingId = "44444444-4444-4444-8444-444444444444";

/** Simule le requireAuth du rôle A : pose req.userId. */
function requireUser(userId: string): RequestHandler {
  return (req, _res, next) => {
    (req as typeof req & { userId?: string }).userId = userId;
    next();
  };
}

/** Simule un requireManager accordant le rôle gestionnaire (middleware du rôle A). */
const grantManager: RequestHandler = (_req, _res, next) => next();

/** Simule un requireManager refusant le rôle gestionnaire. */
const forbidManager: RequestHandler = (_req, res) => {
  res.status(403).json({ error: { code: "forbidden", message: "Acces refuse" } });
};

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

/** Token valide au moment present : creneau englobant l'horloge reelle. */
function validToken(bid = bookingId): string {
  const now = nowSec();
  return signQr({ bid, nbf: now - 3600, exp: now + 3600 }, KEY);
}

function managerApp(requireManager: RequestHandler = grantManager) {
  return createApp({ requireAuth: requireUser(managerId), requireManager });
}

describe("POST /qr/verify — acces et validation", () => {
  it("refuse sans authentification (401)", async () => {
    const app = createApp();
    const res = await request(app).post("/qr/verify").send({ token: validToken() }).expect(401);
    expect(res.body).toEqual({ error: { code: "unauthorized", message: "Authentification requise" } });
  });

  it("refuse par defaut sans requireManager injecte (403 fail-closed)", async () => {
    const app = createApp({ requireAuth: requireUser(managerId) });
    const res = await request(app).post("/qr/verify").send({ token: validToken() }).expect(403);
    expect(res.body).toEqual({ error: { code: "forbidden", message: "Acces refuse" } });
  });

  it("refuse un utilisateur non-manager (403)", async () => {
    const app = managerApp(forbidManager);
    const res = await request(app).post("/qr/verify").send({ token: validToken() }).expect(403);
    expect(res.body.error.code).toBe("forbidden");
  });

  it("retourne 400 pour un body vide", async () => {
    const res = await request(managerApp()).post("/qr/verify").send({}).expect(400);
    expect(res.body).toEqual({ error: { code: "validation_error", message: "Requete invalide" } });
  });

  it("retourne 400 pour un token vide", async () => {
    const res = await request(managerApp()).post("/qr/verify").send({ token: "" }).expect(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("retourne 400 pour une propriete supplementaire dans le body", async () => {
    const res = await request(managerApp()).post("/qr/verify").send({ token: validToken(), foo: "bar" }).expect(400);
    expect(res.body.error.code).toBe("validation_error");
  });
});

describe("POST /qr/verify — verification du token", () => {
  it("repond bad_signature pour un token signe avec une autre cle", async () => {
    const now = nowSec();
    const forged = signQr({ bid: bookingId, nbf: now - 3600, exp: now + 3600 }, "autre-cle-autre-cle-autre-cle-autre-cle");
    const res = await request(managerApp()).post("/qr/verify").send({ token: forged }).expect(200);
    expect(res.body).toEqual({ valid: false, reason: "bad_signature" });
    expect(Object.keys(res.body).sort()).toEqual(["reason", "valid"]);
  });

  it("repond expired pour un token dont le creneau est passe", async () => {
    const now = nowSec();
    const expired = signQr({ bid: bookingId, nbf: now - 7200, exp: now - 3600 }, KEY);
    const res = await request(managerApp()).post("/qr/verify").send({ token: expired }).expect(200);
    expect(res.body).toEqual({ valid: false, reason: "expired" });
    expect(Object.keys(res.body).sort()).toEqual(["reason", "valid"]);
  });

  it("repond not_yet_valid pour un token dont le creneau est futur", async () => {
    const now = nowSec();
    const future = signQr({ bid: bookingId, nbf: now + 3600, exp: now + 7200 }, KEY);
    const res = await request(managerApp()).post("/qr/verify").send({ token: future }).expect(200);
    expect(res.body).toEqual({ valid: false, reason: "not_yet_valid" });
  });

  it("repond malformed pour un token mal forme", async () => {
    const res = await request(managerApp()).post("/qr/verify").send({ token: "pas-un-token" }).expect(200);
    expect(res.body).toEqual({ valid: false, reason: "malformed" });
  });

  it("accepte le premier scan puis refuse le replay sur la meme application", async () => {
    // Une seule instance d'application : le ScanStore est partage entre les requetes.
    const app = managerApp();
    const token = validToken();
    const first = await request(app).post("/qr/verify").send({ token }).expect(200);
    expect(first.body).toEqual({ valid: true, bookingId });
    expect(Object.keys(first.body).sort()).toEqual(["bookingId", "valid"]);
    const replay = await request(app).post("/qr/verify").send({ token }).expect(200);
    expect(replay.body).toEqual({ valid: false, reason: "already_used" });
    expect(Object.keys(replay.body).sort()).toEqual(["reason", "valid"]);
  });
});

describe("POST /qr/verify — limitation de débit dédiée", () => {
  it("bloque la 11e requête avec 429 après 10 requêtes autorisées (limite par défaut)", async () => {
    // Une seule instance : le MemoryStore du limiter dédié est partagé.
    // Tokens distincts pour éviter tout already_used avant la 11e requête.
    const app = managerApp();
    const tokens = Array.from({ length: 11 }, () => validToken());
    for (const token of tokens.slice(0, 10)) {
      const res = await request(app).post("/qr/verify").send({ token }).expect(200);
      expect(res.body.valid).toBe(true);
    }
    const blocked = await request(app).post("/qr/verify").send({ token: tokens.at(-1) }).expect(429);
    expect(blocked.body).toEqual({ error: { code: "too_many_requests", message: "Trop de requêtes" } });
    expect(Object.keys(blocked.body).sort()).toEqual(["error"]);
  });
});
