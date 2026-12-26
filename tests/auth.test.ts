import { randomBytes } from "node:crypto";
import rateLimit from "express-rate-limit";
import request from "supertest";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import express from "express";
import { createApp } from "../src/app";
import { config } from "../src/config";
import { createRequireAuth, SESSION_COOKIE_NAME } from "../src/middleware/requireAuth";
import { InMemoryUsersRepository } from "../src/repositories/memory-users";
import { createAuthRouter } from "../src/routes/auth";
import { CSRF_COOKIE_NAME, requireCsrf } from "../src/middleware/requireCsrf";
import { requireRole } from "../src/middleware/requireRole";
import { errorHandler } from "../src/middleware/errors";
import { resetLoginRateLimitForTests } from "../src/middleware/loginRateLimit";

const testUsers = new InMemoryUsersRepository();
const testRequireAuth = createRequireAuth(testUsers);
const app = createApp({
  authRouter: createAuthRouter({ users: testUsers, requireAuth: testRequireAuth }),
});
const TEST_PASSWORD = randomBytes(32).toString("hex");

async function demoUser() {
  const user = await testUsers.findByEmail("test@cowork.ma");
  if (!user) throw new Error("Utilisateur de test absent");
  return user;
}

// [TEST : signatures JWT] Centralise les tokens de test sans secret codé en dur.
function createTestToken(
  payload: jwt.JwtPayload,
  signingKey = config.jwtSecret,
  options: jwt.SignOptions = {},
): string {
  return jwt.sign(payload, signingKey, { ...options, algorithm: "HS256" });
}

// [TEST : protection CSRF] Les mutations d'auth utilisent le même couple cookie/en-tête que le navigateur.
function authPost(path: string) {
  const csrfToken = randomBytes(32).toString("hex");
  return request(app).post(path)
    .set("Cookie", `${CSRF_COOKIE_NAME}=${csrfToken}`)
    .set("X-CSRF-Token", csrfToken);
}

// [TEST : endpoint RBAC isolé] Expose un endpoint protégé pour valider les réponses 401/403/200.
const rbacApp = express();
rbacApp.use(cookieParser());
// [FIX : CSRF global sur rbacApp] requireCsrf est appliqué directement via app.use() pour
// que CodeQL trace la protection depuis cookieParser() vers le handler /admin.
// Les méthodes GET/HEAD/OPTIONS sont exemptées à l'intérieur de requireCsrf.
rbacApp.use(requireCsrf);
rbacApp.post("/admin", rateLimit({
  windowMs: config.authRateLimitWindowMs,
  limit: config.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
}), testRequireAuth, requireRole("manager"), (_req, res) => res.status(200).json({ ok: true }));
rbacApp.use(errorHandler);

// [TEST : route RBAC] Construit une requête mutante protégée avec cookie CSRF synchronisé.
function rbacPost(sessionToken?: string) {
  const csrfToken = randomBytes(32).toString("hex");
  const sessionCookie = sessionToken ? `; ${SESSION_COOKIE_NAME}=${sessionToken}` : "";
  return request(rbacApp).post("/admin")
    .set("Cookie", `${CSRF_COOKIE_NAME}=${csrfToken}${sessionCookie}`)
    .set("X-CSRF-Token", csrfToken);
}

function getSetCookies(res: request.Response): string[] {
  const raw = res.headers["set-cookie"];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

function getCookiePair(cookies: string[], name: string): string | undefined {
  return cookies.find((c) => c.startsWith(`${name}=`))?.split(";")[0];
}

describe("Auth API - Étapes 1, 2 & 3", () => {
  beforeAll(async () => {
    await testUsers.create({
      email: "test@cowork.ma",
      name: "Compte Demo",
      passwordHash: await bcrypt.hash(TEST_PASSWORD, 10),
      role: "user",
    });
  });

  // [TEST : isolation rate-limit] Chaque test repart d'une fenêtre de connexion vide.
  beforeEach(async () => {
    await resetLoginRateLimitForTests();
    const user = await demoUser();
    await testUsers.resetLoginFailures(user.id);
  });

  it("Étape 1 : retourne le même message générique pour email inconnu et mauvais mot de passe", async () => {
    const resUnknown = await authPost("/auth/login")
      .send({ email: "inconnu@cowork.ma", password: "WrongPassword!" });

    const resWrongPass = await authPost("/auth/login")
      .send({ email: "test@cowork.ma", password: "WrongPassword!" });

    expect(resUnknown.status).toBe(401);
    expect(resWrongPass.status).toBe(401);
    expect(resUnknown.body.error).toEqual({
      code: "invalid_credentials",
      message: "Identifiants invalides",
    });
    expect(resWrongPass.body.error).toEqual({
      code: "invalid_credentials",
      message: "Identifiants invalides",
    });
  });

  it("Étape 2 : bloque l'injection SQL ' OR 1=1 -- et l'apostrophe isolée", async () => {
    const resSqli = await authPost("/auth/login")
      .send({ email: "' OR 1=1 --", password: "wrong" });

    const resQuote = await authPost("/auth/login")
      .send({ email: "'", password: "wrong" });

    expect(resSqli.status).toBe(400);
    expect(resSqli.body.error.code).toBe("validation_error");
    expect(getSetCookies(resSqli)).toHaveLength(0);

    expect(resQuote.status).toBe(400);
    expect(resQuote.body.error.code).toBe("validation_error");
  });

  it("Étape 2 : bloque le bypass de validation client et le mot de passe de 11 caractères", async () => {
    const resInvalid = await authPost("/auth/register")
      .send({ email: "pas-un-email", password: "1" });

    const resShort = await authPost("/auth/register")
      .send({ email: "court@cowork.ma", password: "ShortPass1!" });

    expect(resInvalid.status).toBe(400);
    expect(resInvalid.body.error.code).toBe("validation_error");
    expect(resShort.status).toBe(400);
    expect(resShort.body.error.code).toBe("validation_error");
  });

  // [TEST : verrouillage compte] Les échecs répétés activent le verrou sans changer la réponse anti-énumération.
  it("verrouille un compte après cinq mots de passe invalides puis permet le déverrouillage", async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      await authPost("/auth/login")
        .send({ email: "test@cowork.ma", password: `bad-${randomBytes(16).toString("hex")}` })
        .expect(401);
    }
    const locked = await demoUser();
    expect(locked.failedLogins).toBe(5);
    expect(locked.lockedUntil?.getTime()).toBeGreaterThan(Date.now());

    await resetLoginRateLimitForTests();
    await authPost("/auth/login")
      .send({ email: "test@cowork.ma", password: TEST_PASSWORD })
      .expect(401);
    await testUsers.resetLoginFailures(locked.id);
    await authPost("/auth/login")
      .send({ email: "test@cowork.ma", password: TEST_PASSWORD })
      .expect(200);
  });

  it("Étape 2 (OpenAPI) : gère le champ name optionnel et rejette > 100 caractères", async () => {
    const resWithName = await authPost("/auth/register")
      .send({ email: "alice@cowork.ma", password: TEST_PASSWORD, name: "Alice CoWork" });

    const resWithoutName = await authPost("/auth/register")
      .send({ email: "sansnom@cowork.ma", password: TEST_PASSWORD });

    const resTooLong = await authPost("/auth/register")
      .send({ email: "long@cowork.ma", password: TEST_PASSWORD, name: "a".repeat(101) });

    expect(resWithName.status).toBe(201);
    expect(resWithName.body.name).toBe("Alice CoWork");
    expect(resWithoutName.status).toBe(201);
    expect(resWithoutName.body.name).toBeUndefined();
    expect(resTooLong.status).toBe(400);
  });

  it("Étape 2 : rejette les champs inattendus (z.strictObject)", async () => {
    const res = await authPost("/auth/register")
      .send({
        email: "extra@cowork.ma",
        password: TEST_PASSWORD,
        extraField: "unexpected",
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  // [TEST : inscription anti-élévation] Zod refuse tout champ de privilège et la base reste intacte.
  it.each([{ role: "admin" }, { isAdmin: true }, { permissions: ["*"] }])(
    "Étape 4 : rejette les champs de privilège $role",
    async (privilegeFields) => {
      const email = `step4-${Math.random()}@cowork.ma`;
      const res = await authPost("/auth/register").send({
        email,
        password: TEST_PASSWORD,
        ...privilegeFields,
      });
      expect(res.status).toBe(400);
      await expect(testUsers.findByEmail(email)).resolves.toBeUndefined();
    }
  );

  // [TEST : rôle forcé en base] Une inscription valide crée toujours un compte user.
  it("Étape 4 : attribue le rôle user à toute inscription valide", async () => {
    const email = `step4-user-${Math.random()}@cowork.ma`;
    const res = await authPost("/auth/register").send({ email, password: TEST_PASSWORD });
    const row = await testUsers.findByEmail(email);
    expect(res.status).toBe(201);
    expect(row?.role).toBe("user");
  });

  // [TEST : identité serveur] Les en-têtes et paramètres client ne modifient jamais le rôle stocké.
  it("Étape 4 : ignore les rôles falsifiés côté client sur /auth/me", async () => {
    const login = await authPost("/auth/login").send({ email: "test@cowork.ma", password: TEST_PASSWORD });
    const session = getCookiePair(getSetCookies(login), SESSION_COOKIE_NAME) as string;
    const res = await request(app).get("/auth/me?role=admin").set("Cookie", session)
      .set("X-Role", "admin").set("X-User-Role", "admin").send({ role: "admin" });
    expect(res.status).toBe(200);
    expect(res.body.role).toBe("user");
  });

  // [TEST : robustesse de session] Une signature invalide, une mauvaise clé ou une expiration donne 401.
  it.each([
    ["malformed", "not-a-jwt"],
    ["mauvaise clé", createTestToken({ sub: "x", role: "manager" }, randomBytes(32).toString("hex"))],
    ["expiré", createTestToken({ sub: "x", role: "user", exp: 1 })],
  ])("Étape 4 : refuse un cookie %s", async (_label, token) => {
    const res = await request(app).get("/auth/me").set("Cookie", `${SESSION_COOKIE_NAME}=${token}`);
    expect(res.status).toBe(401);
  });

  // [TEST : claim non fiable] Un rôle privilégié dans le JWT est remplacé par le rôle stocké.
  it("Étape 4 : refuse l'accès manager si le rôle enregistré est user", async () => {
    const user = await demoUser();
    const token = createTestToken({ sub: user.id, role: "manager" }, config.jwtSecret, { expiresIn: "1h" });
    const res = await rbacPost(token);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("forbidden");
  });

  // [TEST : RBAC serveur] Seul un rôle manager en base franchit la route protégée.
  it("Étape 4 : autorise manager promu directement en base et refuse l'absence de session", async () => {
    expect((await rbacPost()).status).toBe(401);
    const user = await demoUser();
    await testUsers.setRole(user.id, "manager");
    try {
      const token = createTestToken({ sub: user.id, role: "manager" }, config.jwtSecret, { expiresIn: "1h" });
      expect((await rbacPost(token)).status).toBe(200);
    } finally {
      await testUsers.setRole(user.id, "user");
    }
  });

  it("Étape 3 : login place le JWT en cookie HttpOnly, Secure, SameSite=Strict (absent du JSON)", async () => {
    const res = await authPost("/auth/login")
      .send({ email: "test@cowork.ma", password: TEST_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeUndefined();
    expect(res.body.user.email).toBe("test@cowork.ma");
    expect(typeof res.body.csrfToken).toBe("string");

    const cookies = getSetCookies(res);
    const sessionCookie = cookies.find((c) => c.startsWith("cowork_session="));
    const csrfCookie = cookies.find((c) => c.startsWith("cowork_csrf="));

    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toContain("HttpOnly");
    expect(sessionCookie).toContain("Secure");
    expect(sessionCookie).toContain("SameSite=Strict");

    expect(csrfCookie).toBeDefined();
    expect(csrfCookie).not.toContain("HttpOnly");
    expect(csrfCookie).toContain("Secure");
    expect(csrfCookie).toContain("SameSite=Strict");
  });

  it("Étape 3 : /auth/me exige le cookie cowork_session (rejette sans cookie ou simple Bearer)", async () => {
    const resNoCookie = await request(app).get("/auth/me");
    expect(resNoCookie.status).toBe(401);

    const resBearerOnly = await request(app)
      .get("/auth/me")
      .set("Authorization", "Bearer fake-token");
    expect(resBearerOnly.status).toBe(401);

    const loginRes = await authPost("/auth/login")
      .send({ email: "test@cowork.ma", password: TEST_PASSWORD });

    const sessionPair = getCookiePair(getSetCookies(loginRes), "cowork_session");
    expect(sessionPair).toBeDefined();

    const meRes = await request(app)
      .get("/auth/me")
      .set("Cookie", [sessionPair as string]);

    expect(meRes.status).toBe(200);
    expect(meRes.body.email).toBe("test@cowork.ma");
  });

  it("Étape 3 : /auth/logout bloque sans token CSRF valide (403) et vide les cookies avec CSRF valide", async () => {
    const loginRes = await authPost("/auth/login")
      .send({ email: "test@cowork.ma", password: TEST_PASSWORD });

    const cookies = getSetCookies(loginRes);
    const sessionPair = getCookiePair(cookies, "cowork_session") as string;
    const csrfPair = getCookiePair(cookies, "cowork_csrf") as string;
    const csrfToken = loginRes.body.csrfToken as string;

    const resWithoutCsrf = await request(app)
      .post("/auth/logout")
      .set("Cookie", [sessionPair, csrfPair]);

    expect(resWithoutCsrf.status).toBe(403);
    expect(resWithoutCsrf.body.error.code).toBe("csrf_invalid");

    const resWithCsrf = await request(app)
      .post("/auth/logout")
      .set("Cookie", [sessionPair, csrfPair])
      .set("X-CSRF-Token", csrfToken);

    expect(resWithCsrf.status).toBe(200);
    expect(resWithCsrf.body.message).toBe("Déconnecté");

    const clearedCookies = getSetCookies(resWithCsrf);
    const clearedSession = clearedCookies.find((c) => c.startsWith("cowork_session="));
    expect(clearedSession).toBeDefined();
    expect(clearedSession).toContain("cowork_session=;");
  });
});
