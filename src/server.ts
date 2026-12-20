import { createApp } from "./app";
import { config } from "./config";
import { createPool } from "./db";
import { PgScanStore } from "./repositories/qr-scan";

/**
 * Point d'entrée du serveur.
 *
 * Si DATABASE_URL est définie (obligatoire en production, optionnelle en
 * développement), un Pool pg est créé et PgScanStore est injecté dans
 * l'application : l'anti-rejeu QR est alors persisté en base.
 *
 * TLS : quand DATABASE_SSL=true, le Pool négocie PostgreSQL en TLS avec
 * vérification du certificat serveur (rejectUnauthorized: true) ; sinon la
 * connexion locale actuelle est conservée telle quelle.
 *
 * Sans DATABASE_URL (dev local sans base), createApp utilise InMemoryScanStore
 * par défaut — comportement identique à avant cette étape.
 *
 * Le Pool est créé ici, une seule fois, et partagé via l'injection de
 * dépendances : aucun repository ne crée sa propre connexion.
 */

const pool = createPool(config);
const scanStore = pool ? new PgScanStore(pool) : undefined;

const app = createApp({ scanStore });

const server = app.listen(config.port, () => {
  console.log(JSON.stringify({ level: "info", msg: "server_started", port: config.port }));
});

// Fermeture propre : le Pool est vidé avant l'arrêt du processus.
process.on("SIGTERM", () => {
  server.close(() => {
    if (pool) {
      pool.end().then(() => {
        console.log(JSON.stringify({ level: "info", msg: "pool_closed" }));
      }).catch(() => {
        // Échec ignoré à l'arrêt : le processus se termine de toute façon.
      });
    }
  });
});
