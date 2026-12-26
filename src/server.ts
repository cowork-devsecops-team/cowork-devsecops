import { createApp } from "./app";
import { config } from "./config";
import { db } from "./db";
import { logger } from "./logger";
import { requireAuth } from "./middleware/requireAuth";
import { SqliteBookingsRepository } from "./repositories/bookings";
import { SqliteScanStore } from "./services/qr";

// [SÉCURITÉ : câblage production] Les routes protégées utilisent la session et les dépôts SQLite durables.
createApp({
  requireAuth,
  bookings: new SqliteBookingsRepository(db),
  scanStore: new SqliteScanStore(db),
}).listen(config.port, () => {
  logger.info({ port: config.port }, "server_started");
});
