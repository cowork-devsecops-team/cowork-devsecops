import { createApp } from "./app";
import { config } from "./config";
import { createPool } from "./db";
import { PgScanStore } from "./repositories/qr-scan";
import { logger } from "./logger";

const pool = createPool(config);
const scanStore = pool ? new PgScanStore(pool) : undefined;

const app = createApp({ scanStore, logger });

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