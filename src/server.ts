import { createApp } from "./app";
import { config } from "./config";
import { createPool } from "./pg";
import { PgScanStore } from "./repositories/qr-scan";
import { PgBookingsRepository } from "./repositories/pg-bookings";
import { PgSpacesRepository } from "./repositories/pg-spaces";
import { logger } from "./logger";

const pool = createPool(config);
const scanStore = pool ? new PgScanStore(pool) : undefined;
const bookings = pool ? new PgBookingsRepository(pool) : undefined;
const spaces = pool ? new PgSpacesRepository(pool) : undefined;

const app = createApp({ scanStore, bookings, spaces, logger });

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