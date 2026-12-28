import { createApp } from "./app";
import { config } from "./config";
import { createPool } from "./pg";
import { PgScanStore } from "./repositories/qr-scan";
import { PgBookingsRepository } from "./repositories/pg-bookings";
import { PgSpacesRepository } from "./repositories/pg-spaces";
import { PgUsersRepository } from "./repositories/pg-users";
import { createAuthRouter } from "./routes/auth";
import { createRequireAuth } from "./middleware/requireAuth";
import { requireRole } from "./middleware/requireRole";
import { SqliteBookingsRepository } from "./repositories/bookings";
import { InMemoryPaymentsRepository, PgPaymentsRepository } from "./repositories/payments";
import { SqliteScanStore } from "./services/qr";
import { InMemorySpacesRepository } from "./repositories/spaces";
import { logger } from "./logger";

const pool = createPool(config);
// [SÉCURITÉ : SQLite conditionnelle] Ne charge db.ts qu'en mode local sans DATABASE_URL :
// son import ouvre immédiatement le fichier SQLite, qui ne doit jamais être créé avec PostgreSQL.
const localRepositories = pool ? undefined : (() => {
  // require() volontairement différé : src/db.ts ouvre cowork.sqlite au chargement.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { db } = require("./db") as typeof import("./db");
  // sqlite-users importe db.ts : require() différé pour la même raison.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { SqliteUsersRepository } = require("./repositories/sqlite-users") as typeof import("./repositories/sqlite-users");
  const bookings = new SqliteBookingsRepository(db);
  return {
    bookings,
    spaces: new InMemorySpacesRepository(),
    scanStore: new SqliteScanStore(db),
    users: new SqliteUsersRepository(),
    payments: new InMemoryPaymentsRepository(bookings),
  };
})();
const bookings = pool ? new PgBookingsRepository(pool) : localRepositories!.bookings;
const spaces = pool ? new PgSpacesRepository(pool) : localRepositories!.spaces;
const scanStore = pool ? new PgScanStore(pool) : localRepositories!.scanStore;
const users = pool ? new PgUsersRepository(pool) : localRepositories!.users;
const requireAuthMw = createRequireAuth(users);
const authRouter = createAuthRouter({ users, requireAuth: requireAuthMw });
// [SÉCURITÉ : PostgreSQL uniquement pour les paiements] Aucun repli SQLite : PgPaymentsRepository
// dès que DATABASE_URL est configurée, sinon dépôt mémoire éphémère en dev local sans DB.
const payments = pool ? new PgPaymentsRepository(pool) : localRepositories!.payments;

const app = createApp({
  bookings,
  spaces,
  scanStore,
  payments,
  requireAuth: requireAuthMw,
  authRouter,
  requireManager: requireRole("manager"),
  logger,
});

const server = app.listen(config.port, () => {
  logger.info({ port: config.port }, "server_started");
});

process.on("SIGTERM", () => {
  server.close(() => {
    if (pool) {
      pool.end()
        .then(() => {
          logger.info("pool_closed");
        })
        .catch((err: unknown) => {
          logger.error({ err }, "pool_close_failed");
        });
    }
  });
});
