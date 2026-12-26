import type { RequestHandler } from "express";
import { InMemoryUsersRepository } from "./repositories/memory-users";
import { createRequireAuth } from "./middleware/requireAuth";
import { createAuthRouter } from "./routes/auth";

// [SÉCURITÉ : repli sans persistance] Le mode local sans PostgreSQL est éphémère.
export function createDefaultAuthRouter(): RequestHandler {
  const users = new InMemoryUsersRepository();
  return createAuthRouter({ users, requireAuth: createRequireAuth(users) });
}
