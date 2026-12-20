import request from "supertest";
import { createApp } from "../src/app";

const app = createApp();

describe("Auth API - Étapes 1 & 2", () => {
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

  it("Connexion valide avec le compte seed", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "test@cowork.ma", password: "Password123!" });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe("string");
    expect(res.body.user.email).toBe("test@cowork.ma");
  });

  it("Étape 2 : bloque l'injection SQL ' OR 1=1 -- sur /auth/login", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "' OR 1=1 --", password: "wrong" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
    expect(res.body.token).toBeUndefined();
  });

  it("Étape 2 : bloque une apostrophe isolée sans erreur 500", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "'", password: "wrong" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("Étape 2 : bloque le bypass de validation client sur /auth/register", async () => {
    const res = await request(app)
      .post("/auth/register")
      .send({ email: "pas-un-email", password: "1" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("Étape 2 (OpenAPI) : rejette un mot de passe de 11 caractères à l'inscription", async () => {
    const res = await request(app)
      .post("/auth/register")
      .send({ email: "court@cowork.ma", password: "ShortPass1!" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("Étape 2 (OpenAPI) : gère le champ name optionnel et maxLength 100", async () => {
    const resWithName = await request(app)
      .post("/auth/register")
      .send({ email: "alice@cowork.ma", password: "Password123!", name: "Alice CoWork" });

    expect(resWithName.status).toBe(201);
    expect(resWithName.body.name).toBe("Alice CoWork");

    const resWithoutName = await request(app)
      .post("/auth/register")
      .send({ email: "sansnom@cowork.ma", password: "Password123!" });

    expect(resWithoutName.status).toBe(201);
    expect(resWithoutName.body.name).toBeUndefined();

    const resTooLong = await request(app)
      .post("/auth/register")
      .send({ email: "long@cowork.ma", password: "Password123!", name: "a".repeat(101) });

    expect(resTooLong.status).toBe(400);
    expect(resTooLong.body.error.code).toBe("validation_error");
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
});