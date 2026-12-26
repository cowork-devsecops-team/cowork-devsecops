import express from "express";
import request from "supertest";
import { createApp } from "../src/app";
import { audit, createLogger } from "../src/logger";
import { errorHandler } from "../src/middleware/errors";
import { requestLogger } from "../src/middleware/requestLogger";

// Capture les lignes ecrites par le logger, pour pouvoir les verifier.
function capture() {
  const lines: string[] = [];
  const log = createLogger({ write: (line: string) => void lines.push(line) }, "info");
  return {
    log,
    raw: () => lines.join(""),
    entries: () => lines.map((l) => JSON.parse(l) as Record<string, unknown>),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("logger JSON : format", () => {
  it("ecrit une ligne JSON avec niveau, date ISO, service et message", () => {
    const c = capture();
    c.log.info({ port: 3000 }, "server_started");
    const [e] = c.entries();
    expect(e.level).toBe("info");
    expect(typeof e.time).toBe("string");
    expect(Number.isNaN(Date.parse(String(e.time)))).toBe(false);
    expect(e.service).toBe("cowork-api");
    expect(e.msg).toBe("server_started");
  });
});

describe("logger JSON : donnees sensibles", () => {
  it("masque mots de passe, jetons et donnees de carte, meme imbriques", () => {
    const c = capture();
    c.log.info(
      {
        password: "<PASSWORD_FIXTURE>",
        user: { refreshToken: "<TOKEN_FIXTURE>", password: "<PASSWORD_FIXTURE>" },
        payment: { cardNumber: "<PAN_FIXTURE>" },
      },
      "test",
    );
    const out = c.raw();
    expect(out).not.toContain("<PASSWORD_FIXTURE>");
    expect(out).not.toContain("<TOKEN_FIXTURE>");
    expect(out).not.toContain("<PAN_FIXTURE>");
    expect(out).toContain("[MASQUE]");
  });

  // [TEST : audit sans secrets] Les secrets de session et de configuration restent masqués.
  it("masque cookie, CSRF, clés de signature et Authorization", () => {
    const c = capture();
    c.log.info({ cookie: "cookie-secret", csrf: "csrf-secret", jwtSecret: "jwt-secret", qrSigningKey: "qr-secret", authorization: "Bearer test" }, "audit-test");
    const raw = c.raw();
    for (const value of ["cookie-secret", "csrf-secret", "jwt-secret", "qr-secret", "Bearer test"]) {
      expect(raw).not.toContain(value);
    }
    expect(raw.match(/\[MASQUE\]/g)?.length).toBeGreaterThanOrEqual(5);
  });
});

describe("logger JSON : evenements d'audit", () => {
  it("ecrit type=audit et le nom de l'evenement", () => {
    const c = capture();
    audit("auth.login.failure", { userId: "u1", reason: "bad_password" }, c.log);
    const [e] = c.entries();
    expect(e).toMatchObject({ type: "audit", event: "auth.login.failure", userId: "u1", reason: "bad_password" });
  });

  it("un champ passe en parametre ne peut pas remplacer type ou event", () => {
    const c = capture();
    audit("qr.rejected", { type: "faux", event: "faux" }, c.log);
    const [e] = c.entries();
    expect(e.type).toBe("audit");
    expect(e.event).toBe("qr.rejected");
  });
});

describe("logger JSON : requetes HTTP", () => {
  it("donne un identifiant de requete genere par le serveur, pas celui du client", async () => {
    const c = capture();
    const res = await request(createApp({ logger: c.log }))
      .get("/health")
      .set("X-Request-Id", 'faux","level":"info","msg":"injecte');
    expect(res.headers["x-request-id"]).toMatch(UUID);
    const [e] = c.entries();
    expect(e.reqId).toBe(res.headers["x-request-id"]);
    expect(c.raw()).not.toContain("injecte");
  });

  it("journalise methode, chemin, statut et duree, sans en-tetes ni query string", async () => {
    const c = capture();
    await request(createApp({ logger: c.log }))
      .get("/health?token=secret-dans-url")
      .set("Authorization", "Bearer jeton-tres-secret")
      .set("Cookie", "refresh=cookie-secret");
    const [e] = c.entries();
    expect(e.msg).toBe("request_completed");
    expect(e.req).toMatchObject({ method: "GET", path: "/health" });
    expect(e.res).toEqual({ statusCode: 200 });
    expect(typeof e.durationMs).toBe("number");
    const out = c.raw();
    expect(out).not.toContain("secret-dans-url");
    expect(out).not.toContain("jeton-tres-secret");
    expect(out).not.toContain("cookie-secret");
  });

  it("un evenement d'audit emis dans une route porte le meme reqId que la requete", async () => {
    const c = capture();
    const app = express();
    app.use(requestLogger(c.log));
    app.post("/login", (req, res) => {
      audit("auth.login.failure", { reason: "bad_password" }, req.log);
      res.status(401).json({ error: { code: "unauthorized", message: "Identifiants invalides" } });
    });

    const res = await request(app).post("/login");
    const [auditLine, requestLine] = c.entries();
    expect(auditLine).toMatchObject({ type: "audit", event: "auth.login.failure", reqId: res.headers["x-request-id"] });
    expect(requestLine.reqId).toBe(res.headers["x-request-id"]);
  });

  it("niveau warn pour une erreur client (404)", async () => {
    const c = capture();
    await request(createApp({ logger: c.log })).get("/nimporte-quoi");
    expect(c.entries()[0].level).toBe("warn");
  });

  it("niveau error avec la stack cote serveur pour une erreur 500, message generique cote client", async () => {
    const c = capture();
    const app = express();
    app.use(requestLogger(c.log));
    app.get("/boom", () => {
      throw new Error("detail interne");
    });
    app.use(errorHandler);

    const res = await request(app).get("/boom");
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("detail interne");

    const lines = c.entries();
    expect(lines).toHaveLength(1);
    expect(lines[0].level).toBe("error");
    expect(lines[0].msg).toBe("request_failed");
    expect((lines[0].err as { message: string }).message).toBe("detail interne");
  });
});
