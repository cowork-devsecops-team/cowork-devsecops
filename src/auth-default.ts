import type { RequestHandler } from "express";
import type { UsersRepository } from "./repositories/users";

/**
 * Stack d'authentification de repli, adossée à SQLite (better-sqlite3).
 *
 * Réservée aux tests unitaires et au dev sans DATABASE_URL : le require()
 * est différé pour que src/db.ts — qui ouvre cowork.sqlite au chargement —
 * ne soit jamais importé en production. server.ts injecte toujours le
 * router PostgreSQL quand DATABASE_URL est configurée ; en production la
 * configuration l'exige, donc ce repli ne s'exécute jamais en déployé.
 */
export function createDefaultAuthRouter(): RequestHandler {
  // require() volontairement différé : voir commentaire ci-dessus.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { SqliteUsersRepository } = require("./repositories/sqlite-users") as {
    SqliteUsersRepository: new () => UsersRepository;
  };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createRequireAuth } = require("./middleware/requireAuth") as {
    createRequireAuth: (users: UsersRepository) => RequestHandler;
  };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createAuthRouter } = require("./routes/auth") as {
    createAuthRouter: (deps: {
      users: UsersRepository;
      requireAuth: RequestHandler;
    }) => RequestHandler;
  };

  const users = new SqliteUsersRepository();
  return createAuthRouter({ users, requireAuth: createRequireAuth(users) });
}
