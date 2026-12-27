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
import { db } from "./db";
import { SqliteBookingsRepository } from "./repositories/bookings";
import { SqliteUsersRepository } from "./repositories/sqlite-users";
import { SqlitePaymentsRepository } from "./repositories/payments";
import { SqliteScanStore } from "./services/qr";
import { InMemorySpacesRepository } from "./repositories/spaces";
import { logger } from "./logger";

const pool = createPool(config);
const bookings = pool ? new PgBookingsRepository(pool) : new SqliteBookingsRepository(db);
const spaces = pool ? new PgSpacesRepository(pool) : new InMemorySpacesRepository();
const scanStore = pool ? new PgScanStore(pool) : new SqliteScanStore(db);
const users = pool ? new PgUsersRepository(pool) : new SqliteUsersRepository();
const requireAuthMw = createRequireAuth(users);
const authRouter = createAuthRouter({ users, requireAuth: requireAuthMw });
// [SÉCURITÉ : câblage] PostgreSQL pour les données quand DATABASE_URL est configurée ;
// repli SQLite mémoire/fichier en dev et tests. Les paiements restent sur SQLite jusqu'à
// l'integration du dépôt PostgreSQL dédié (suivi séparé).
const payments = new SqlitePaymentsRepository(db);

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