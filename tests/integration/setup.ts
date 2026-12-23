/**
 * globalSetup Jest — tests d'intégration PgScanStore.
 *
 * Démarre un conteneur PostgreSQL 16 éphémère sur le port 5433
 * (port 5432 réservé au conteneur Hyperswitch existant).
 *
 * Important : pg_isready via le socket Unix répond « prêt » pendant la phase
 * temporaire d'initialisation de l'image Docker, alors que le port TCP 5432 du
 * conteneur n'écoute pas encore. L'attente utilise donc une véritable
 * connexion applicative (rôle cowork_app, port hôte 5433) jusqu'à succès :
 * cela garantit à la fois que le serveur final écoute et que 01-schema.sql puis 02-test-fixture.sql
 * (rôle, tables, permissions) a bien été exécuté.
 *
 * Le conteneur est nommé cowork-test-pg : teardown.ts le supprime
 * uniquement par ce nom, sans toucher aux autres conteneurs.
 */

import { spawnSync } from "child_process";
import * as path from "path";
import * as fs from "fs";
import { Client } from "pg";

const CONTAINER_NAME = "cowork-test-pg";
const HOST_PORT = "5433";
const DB_NAME = "cowork_test";
const SUPERUSER = "cowork_su";
const SUPERUSER_PWD = "cowork_su_test_pwd";
// Schéma officiel du projet (rôle C), monté tel quel dans le conteneur de test.
const SCHEMA_SQL = path.resolve(__dirname, "../../db/init/01-schema.sql");
// Initialisation test uniquement : rôle applicatif minimal + fixture QR.
const FIXTURE_SQL = path.resolve(__dirname, "../../docker/test-pg/02-test-fixture.sql");
// Fichier temporaire utilisé pour transmettre l'URL aux workers Jest.
export const ENV_FILE = path.resolve(__dirname, "../../.cowork-test-pg.env");
// URL de connexion du rôle applicatif, lue par les tests.
export const APP_URL =
  `postgresql://cowork_app:cowork_test_pwd@localhost:${HOST_PORT}/${DB_NAME}`;

/** Exécute une commande et retourne stdout ; lève une erreur si le code de sortie est non nul. */
function run(cmd: string): string {
  const result = spawnSync(cmd, { shell: true, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(
      `Commande échouée (exit ${result.status ?? "?"})\n` +
        `  cmd : ${cmd}\n` +
        `  stderr : ${result.stderr ?? ""}`,
    );
  }
  return result.stdout ?? "";
}

/** Attente synchrone (blocante) du thread, en millisecondes. */
function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Attend que la connexion applicative (cowork_app, port hôte) réusse.
 * Retry jusqu'à timeout : couvre l'initdb, l'exécution de 01-schema.sql puis 02-test-fixture.sql et le
 * redémarrage final du serveur.
 */
async function waitForApp(url: string, timeoutMs = 60000): Promise<void> {
  const start = Date.now();
  let lastError = "";
  while (Date.now() - start < timeoutMs) {
    const client = new Client({ connectionString: url });
    try {
      await client.connect();
      await client.query("SELECT 1");
      return;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    } finally {
      await client.end().catch(() => undefined);
    }
    sleepSync(500);
  }
  throw new Error(
    `Connexion applicative impossible sur ${HOST_PORT} après ${timeoutMs} ms. ` +
      `Dernière erreur : ${lastError}`,
  );
}

export default async function globalSetup(): Promise<void> {
  // Arrêt préventif d'un éventuel conteneur résiduel du même nom.
  spawnSync(`docker rm -f ${CONTAINER_NAME}`, { shell: true });

  // Démarrage du conteneur éphémère.
  // Montages ordonnés par nom : schéma officiel (01) puis fixture de test (02).
  //   PostgreSQL l'exécute automatiquement lors du premier démarrage.
  run(
    `docker run -d` +
      ` --name ${CONTAINER_NAME}` +
      ` -p ${HOST_PORT}:5432` +
      ` -e POSTGRES_DB=${DB_NAME}` +
      ` -e POSTGRES_USER=${SUPERUSER}` +
      ` -e POSTGRES_PASSWORD=${SUPERUSER_PWD}` +
      ` -v "${SCHEMA_SQL}:/docker-entrypoint-initdb.d/01-schema.sql:ro"` +
      ` -v "${FIXTURE_SQL}:/docker-entrypoint-initdb.d/02-test-fixture.sql:ro"` +
      ` postgres:16-alpine`,
  );

  // Attente d'une connexion applicative réelle : voir en-tête du fichier.
  await waitForApp(APP_URL);

  // Écriture dans un fichier temporaire (.cowork-test-pg.env) :
  // chemin statique construit avec __dirname, sans entrée utilisateur.
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- faux positif : chemin statique construit avec __dirname.
  fs.writeFileSync(ENV_FILE, APP_URL, "utf8");

  console.log(`\n[integration] conteneur ${CONTAINER_NAME} prêt sur le port ${HOST_PORT}.`);
}
