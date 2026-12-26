import { randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import type { Logger } from "pino";
import { createApp } from "../src/app";
import { db } from "../src/db";
import { config } from "../src/config";
import { createLogger } from "../src/logger";
import { resetLoginRateLimitForTests } from "../src/middleware/loginRateLimit";
import { CSRF_COOKIE_NAME } from "../src/middleware/requireCsrf";

const TEST_EMAIL = `rate-limit-${randomUUID()}@cowork.invalid`;
const TEST_PASSWORD = randomBytes(32).toString("hex");

// [TEST : protection CSRF] Les tentatives de connexion portent le cookie et l'en-tête associés.
function loginPost(app: ReturnType<typeof createApp>) {
  const csrfToken = randomBytes(32).toString("hex");
  return request(app).post("/auth/login")
    .set("Cookie", `${CSRF_COOKIE_NAME}=${csrfToken}`)
    .set("X-CSRF-Token", csrfToken);
}

// [TEST : journal d'audit] Capture les lignes Pino sans écrire de secret dans les preuves.
function captureLogger(): { logger: Logger; entries: () => Record<string, unknown>[]; raw: () => string } {
  const lines: string[] = [];
  const logger = createLogger({ write: (line: string) => void lines.push(line) }, "info");
  return {
    logger,
    entries: () => lines.filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>),
    raw: () => lines.join(""),
  };
}

describe("Étape 5 — limiteur et audit de connexion", () => {
  // [TEST : compte éphémère] Aucun mot de passe ou utilisateur de démonstration n'est versionné.
  beforeAll(async () => {
    const csrfToken = randomBytes(32).toString("hex");
    await request(createApp()).post("/auth/register")
      .set("Cookie", `${CSRF_COOKIE_NAME}=${csrfToken}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD })
      .expect(201);
  });

  // [TEST : fenêtre isolée] Réinitialise le store mémoire entre les scénarios.
  beforeEach(async () => {
    await resetLoginRateLimitForTests();
  });

  // [TEST : anti-brute-force] Les essais autorisés gardent 401 puis le suivant reçoit 429.
  it("limite POST /auth/login et renvoie Retry-After et RateLimit-*", async () => {
    const app = createApp();
    expect(app.get("trust proxy")).toBe(false);
    const results = [];
    const expectedProxyWarning = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      for (let i = 0; i < config.loginRateLimitMax + 1; i++) {
        results.push(await loginPost(app)
          .set("X-Forwarded-For", `198.51.100.${i + 1}`)
          .send({ email: "unknown-rate-limit@cowork.local", password: randomBytes(32).toString("hex") }));
      }
    } finally {
      expectedProxyWarning.mockRestore();
    }

    expect(results.slice(0, config.loginRateLimitMax).every((res) => res.status === 401)).toBe(true);
    const blocked = results.at(-1);
    expect(blocked?.status).toBe(429);
    expect(blocked?.body.error).toEqual({
      code: "rate_limited",
      message: "Trop de tentatives de connexion. Réessayez plus tard.",
    });
    expect(Number(blocked?.headers["retry-after"])).toBeGreaterThan(0);
    expect(blocked?.headers["ratelimit-limit"]).toBe(String(config.loginRateLimitMax));
    expect(blocked?.headers["ratelimit-remaining"]).toBe("0");
    expect(blocked?.headers["ratelimit-reset"]).toBeDefined();
  });

  // [TEST : anti-énumération et audit] L'API répond pareil pour compte connu et inconnu.
  it("journalise les échecs avec userId exact ou null sans divulguer de secret", async () => {
    const captured = captureLogger();
    const app = createApp({ logger: captured.logger });
    const known = db.prepare("SELECT id FROM users WHERE email = ?").get(TEST_EMAIL) as { id: string };
    const knownPassword = randomBytes(32).toString("hex");
    const unknownPassword = randomBytes(32).toString("hex");
    const knownResponse = await loginPost(app).send({ email: TEST_EMAIL, password: knownPassword });
    const unknownResponse = await loginPost(app).send({ email: "nobody@cowork.local", password: unknownPassword });

    expect(knownResponse.status).toBe(401);
    expect(unknownResponse.status).toBe(401);
    expect(knownResponse.body).toEqual(unknownResponse.body);
    expect(knownResponse.body.error).toEqual({ code: "invalid_credentials", message: "Identifiants invalides" });

    const failed = captured.entries().filter((entry) => entry.event === "AUTH_FAILED");
    expect(failed).toHaveLength(2);
    expect(failed[0]).toMatchObject({ service: "cowork-api", userId: known.id, method: "POST", path: "/auth/login", statusCode: 401, reason: "invalid_credentials" });
    expect(failed[1]).toMatchObject({ service: "cowork-api", userId: null, method: "POST", path: "/auth/login", statusCode: 401 });
    for (const entry of failed) {
      expect(typeof entry.timestamp).toBe("string");
      expect(new Date(String(entry.timestamp)).toISOString()).toBe(entry.timestamp);
      expect(typeof entry.ip).toBe("string");
    }
    expect(captured.raw()).not.toContain(knownPassword);
    expect(captured.raw()).not.toContain(unknownPassword);
    expect(captured.raw()).not.toMatch(/eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/);
    expect(captured.raw()).not.toContain("cowork_session=");
  });

  // [TEST : audit de succès] La connexion réussie journalise l'identifiant sans cookie/JWT.
  it("journalise AUTH_SUCCESS avec userId et n'écrit aucun jeton", async () => {
    const captured = captureLogger();
    const app = createApp({ logger: captured.logger });
    const user = db.prepare("SELECT id FROM users WHERE email = ?").get(TEST_EMAIL) as { id: string };
    const response = await loginPost(app).send({ email: TEST_EMAIL, password: TEST_PASSWORD });
    expect(response.status).toBe(200);

    const success = captured.entries().find((entry) => entry.event === "AUTH_SUCCESS");
    expect(success).toMatchObject({ service: "cowork-api", userId: user.id, method: "POST", path: "/auth/login", statusCode: 200, reason: "credentials_valid" });
    expect(captured.raw()).not.toContain(TEST_PASSWORD);
    expect(captured.raw()).not.toContain(response.headers["set-cookie"]?.[0]?.split(";")[0] ?? "never-match");
    expect(captured.raw()).not.toMatch(/eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/);
  });

  // [TEST : audit de blocage] Une rafale consignée conserve userId=null et statut 429.
  it("journalise AUTH_RATE_LIMITED sans inclure les champs du body", async () => {
    const captured = captureLogger();
    const app = createApp({ logger: captured.logger });
    let last: request.Response | undefined;
    for (let i = 0; i <= config.loginRateLimitMax; i++) {
      last = await loginPost(app)
        .set("X-Forwarded-For", `203.0.113.${i + 1}`)
        .send({ email: "rate-limit@cowork.local", password: randomBytes(32).toString("hex") });
    }
    expect(last?.status).toBe(429);
    const limited = captured.entries().find((entry) => entry.event === "AUTH_RATE_LIMITED");
    expect(limited).toMatchObject({ service: "cowork-api", userId: null, method: "POST", path: "/auth/login", statusCode: 429, reason: "rate_limit_exceeded" });
    expect(captured.raw()).not.toContain("\"password\"");
  });
});
