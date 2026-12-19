import request from "supertest";
import { createApp } from "../src/app";

const app = createApp();

describe("Auth API - Étape 1 (Anti-énumération)", () => {
  it("retourne exactement le même message générique pour un email inconnu ou un mauvais mot de passe", async () => {
    const resUnknown = await request(app)
      .post("/auth/login")
      .send({ email: "inconnu@cowork.ma", password: "WrongPassword!" });

    const resWrongPass = await request(app)
      .post("/auth/login")
      .send({ email: "test@cowork.ma", password: "WrongPassword!" });

    expect(resUnknown.status).toBe(401);
    expect(resWrongPass.status).toBe(401);
    expect(resUnknown.body.error).toBe("Identifiants invalides");
    expect(resWrongPass.body.error).toBe("Identifiants invalides");
  });
});