// [TEST : helper CSRF] Fournit un cookie et un en-tête CSRF synchronisés pour les requêtes mutantes.
// Toutes les routes POST/PUT/PATCH/DELETE passent désormais par csrfOnMutations dans createApp(),
// ce helper doit donc être utilisé pour chaque requête mutante dans les tests Supertest.
import { randomBytes } from "node:crypto";
import type { Application } from "express";
import request from "supertest";
import { CSRF_COOKIE_NAME } from "../../src/middleware/requireCsrf";

/**
 * Crée une requête Supertest POST avec le couple cookie/en-tête CSRF synchronisé.
 * Usage : csrfPost(app, "/bookings").send(body).expect(201)
 */
export function csrfPost(app: Application, path: string): request.Test {
  const token = randomBytes(32).toString("hex");
  return request(app)
    .post(path)
    .set("Cookie", `${CSRF_COOKIE_NAME}=${token}`)
    .set("X-CSRF-Token", token);
}

/**
 * Crée une requête Supertest POST avec CSRF et un cookie de session supplémentaire.
 */
export function csrfPostWithSession(app: Application, path: string, sessionCookie: string): request.Test {
  const token = randomBytes(32).toString("hex");
  return request(app)
    .post(path)
    .set("Cookie", `${CSRF_COOKIE_NAME}=${token}; ${sessionCookie}`)
    .set("X-CSRF-Token", token);
}

/**
 * Crée une requête Supertest DELETE avec le couple cookie/en-tête CSRF synchronisé.
 */
export function csrfDelete(app: Application, path: string): request.Test {
  const token = randomBytes(32).toString("hex");
  return request(app)
    .delete(path)
    .set("Cookie", `${CSRF_COOKIE_NAME}=${token}`)
    .set("X-CSRF-Token", token);
}
