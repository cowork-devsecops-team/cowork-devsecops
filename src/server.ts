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
import { logger } from "./logger";

const pool = createPool(config);
const scanStore = pool ? new PgScanStore(pool) : undefined;
const bookings = pool ? new PgBookingsRepository(pool) : undefined;
const spaces = pool ? new PgSpacesRepository(pool) : undefined;

// [SÉCURITÉ : source utilisateur] PostgreSQL est obligatoire en production ;
// le fallback sans base est mémoire et éphémère, sans stockage SQLite.
const users = pool ? new PgUsersRepository(pool) : undefined;
const requireAuthMw = users ? createRequireAuth(users) : undefined;
const authRouter = users && requireAuthMw
  ? createAuthRouter({ users, requireAuth: requireAuthMw })
  : undefined;

const app = createApp({
  scanStore,
  bookings,
  spaces,
  authRouter,
  requireAuth: requireAuthMw,
  requireManager: users ? requireRole("manager") : undefined,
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