import request from "supertest";
import { createApp } from "../src/app";

const app = createApp();

function getSetCookies(res: request.Response): string[] {
  const raw = res.headers["set-cookie"];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

function getCookiePair(cookies: string[], name: string): string | undefined {
  return cookies.find((c) => c.startsWith(`${name}=`))?.split(";")[0];
}

describe("Auth API - Étapes 1, 2 & 3", () => {
  it("Étape 1 : retourne le même message générique pour email inconnu et mauvais mot de passe", async () => {
    const resUnknown = await request(app)
      .post("/auth/login")
      .send({ email: "inconnu@cowork.ma", password: "WrongPassword!" });

    const resWrongPass = await request(app)
      .post("/auth/login")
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
    const resSqli = await request(app)
      .post("/auth/login")
      .send({ email: "' OR 1=1 --", password: "wrong" });

    const resQuote = await request(app)
      .post("/auth/login")
      .send({ email: "'", password: "wrong" });

    expect(resSqli.status).toBe(400);
    expect(resSqli.body.error.code).toBe("validation_error");
    expect(getSetCookies(resSqli)).toHaveLength(0);

    expect(resQuote.status).toBe(400);
    expect(resQuote.body.error.code).toBe("validation_error");
  });

  it("Étape 2 : bloque le bypass de validation client et le mot de passe de 11 caractères", async () => {
    const resInvalid = await request(app)
      .post("/auth/register")
      .send({ email: "pas-un-email", password: "1" });

    const resShort = await request(app)
      .post("/auth/register")
      .send({ email: "court@cowork.ma", password: "ShortPass1!" });

    expect(resInvalid.status).toBe(400);
    expect(resInvalid.body.error.code).toBe("validation_error");
    expect(resShort.status).toBe(400);
    expect(resShort.body.error.code).toBe("validation_error");
  });

  it("Étape 2 (OpenAPI) : gère le champ name optionnel et rejette > 100 caractères", async () => {
    const resWithName = await request(app)
      .post("/auth/register")
      .send({ email: "alice@cowork.ma", password: "Password123!", name: "Alice CoWork" });

    const resWithoutName = await request(app)
      .post("/auth/register")
      .send({ email: "sansnom@cowork.ma", password: "Password123!" });

    const resTooLong = await request(app)
      .post("/auth/register")
      .send({ email: "long@cowork.ma", password: "Password123!", name: "a".repeat(101) });

    expect(resWithName.status).toBe(201);
    expect(resWithName.body.name).toBe("Alice CoWork");
    expect(resWithoutName.status).toBe(201);
    expect(resWithoutName.body.name).toBeUndefined();
    expect(resTooLong.status).toBe(400);
  });

  it("Étape 2 : rejette les champs inattendus (z.strictObject)", async () => {
    const res = await request(app)
      .post("/auth/register")
      .send({
        email: "extra@cowork.ma",
        password: "Password123!",
        extraField: "unexpected",
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("Étape 3 : login place le JWT en cookie HttpOnly, Secure, SameSite=Strict (absent du JSON)", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "test@cowork.ma", password: "Password123!" });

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

    const loginRes = await request(app)
      .post("/auth/login")
      .send({ email: "test@cowork.ma", password: "Password123!" });

    const sessionPair = getCookiePair(getSetCookies(loginRes), "cowork_session");
    expect(sessionPair).toBeDefined();

    const meRes = await request(app)
      .get("/auth/me")
      .set("Cookie", [sessionPair as string]);

    expect(meRes.status).toBe(200);
    expect(meRes.body.email).toBe("test@cowork.ma");
  });

  it("Étape 3 : /auth/logout bloque sans token CSRF valide (403) et vide les cookies avec CSRF valide", async () => {
    const loginRes = await request(app)
      .post("/auth/login")
      .send({ email: "test@cowork.ma", password: "Password123!" });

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