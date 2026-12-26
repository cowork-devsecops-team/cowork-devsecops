import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Logger } from "pino";
import { createApp } from "../../src/app";
import { createRequireAuth } from "../../src/middleware/requireAuth";
import { InMemoryUsersRepository } from "../../src/repositories/memory-users";
import { createAuthRouter } from "../../src/routes/auth";

// [TEST : Auth sans SQLite] La fixture est éphémère et son mot de passe est généré au runtime.
export async function createInMemoryAuthApp(logger?: Logger) {
  const users = new InMemoryUsersRepository();
  const password = randomBytes(32).toString("hex");
  const user = await users.create({
    email: "test@cowork.ma",
    name: "Compte Demo",
    passwordHash: await bcrypt.hash(password, 10),
    role: "user",
  });
  const requireAuth = createRequireAuth(users);
  const app = createApp({
    authRouter: createAuthRouter({ users, requireAuth }),
    logger,
  });
  return { app, user, password };
}
