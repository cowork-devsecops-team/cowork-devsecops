/**
 * globalSetup Jest — tests d'intégration PostgreSQL.
 *
 * Le conteneur PostgreSQL 16 reçoit le schéma et le script de permissions
 * officiels, plus une fixture de données. Chaque run a un conteneur et un port
 * isolés; les secrets sont générés en mémoire et transmis par environnement.
 */

import { spawnSync } from "child_process";
import * as path from "path";
import * as fs from "fs";
import { randomBytes } from "node:crypto";
import { Client } from "pg";

const CONTAINER_NAME = `cowork-test-pg-${process.pid}-${Date.now().toString(36)}`;
const DB_NAME = "cowork";
const SUPERUSER = "cowork_su";
const SUPERUSER_PWD = randomBytes(32).toString("base64url");
const APP_DB_PASSWORD = randomBytes(32).toString("base64url");
const SCHEMA_SQL = path.resolve(__dirname, "../../db/init/01-schema.sql");
const ROLE_SCRIPT = path.resolve(__dirname, "../../db/init/02-roles.sh");
const FIXTURE_SQL = path.resolve(__dirname, "../../docker/test-pg/02-test-fixture.sql");
export const ENV_FILE = path.resolve(__dirname, "../../.cowork-test-pg.env");
export const CONTAINER_FILE = path.resolve(__dirname, "../../.cowork-test-pg.container");

function run(cmd: string, args: string[], env: NodeJS.ProcessEnv = process.env): string {
  // nosemgrep: javascript.lang.security.detect-child-process.detect-child-process -- infrastructure de test uniquement : cmd est toujours le littéral "docker" et les args sont construits en interne (chemins de fixtures, jamais de saisie utilisateur).
  const result = spawnSync(cmd, args, { encoding: "utf8", env });
  if (result.status !== 0) {
    throw new Error(
      `Commande échouée (exit ${result.status ?? "?"})\n` +
        `  cmd : ${cmd} ${args.join(" ")}\n` +
        `  stderr : ${result.stderr ?? ""}`,
    );
  }
  return result.stdout ?? "";
}

function removeFileIfPresent(file: string): void {
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- seuls les deux chemins statiques de ce module sont transmis.
    fs.unlinkSync(file);
  } catch (error) {
    if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "ENOENT") {
      throw error;
    }
  }
}

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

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
    `Connexion applicative impossible après ${timeoutMs} ms. Dernière erreur : ${lastError}`,
  );
}

export default async function globalSetup(): Promise<void> {
  let containerStarted = false;
  try {
    const env = {
      ...process.env,
      POSTGRES_PASSWORD: SUPERUSER_PWD,
      APP_DB_PASSWORD,
    };
    run("docker", [
      "run",
      "--detach",
      "--name",
      CONTAINER_NAME,
      "--publish",
      "127.0.0.1::5432",
      "--env",
      "POSTGRES_DB=cowork",
      "--env",
      `POSTGRES_USER=${SUPERUSER}`,
      "--env",
      "POSTGRES_PASSWORD",
      "--env",
      "APP_DB_PASSWORD",
      "--volume",
      `${SCHEMA_SQL}:/docker-entrypoint-initdb.d/01-schema.sql:ro`,
      "--volume",
      `${ROLE_SCRIPT}:/docker-entrypoint-initdb.d/02-roles.sh:ro`,
      "--volume",
      `${FIXTURE_SQL}:/docker-entrypoint-initdb.d/03-test-fixture.sql:ro`,
      "postgres:16-alpine",
    ], env);
    containerStarted = true;

    const mapping = run("docker", ["port", CONTAINER_NAME, "5432/tcp"]).trim().split(/\r?\n/)[0];
    const hostPort = mapping?.match(/:(\d+)$/)?.[1];
    if (!hostPort) throw new Error("Port PostgreSQL du conteneur de test introuvable");

    const appUrl = `postgresql://cowork_app:${APP_DB_PASSWORD}@127.0.0.1:${hostPort}/${DB_NAME}`;
    await waitForApp(appUrl);

    // Fichiers temporaires contenant l'URL et l'identité de ce conteneur.
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemins statiques construits avec __dirname.
    fs.writeFileSync(ENV_FILE, appUrl, { encoding: "utf8", mode: 0o600 });
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemins statiques construits avec __dirname.
    fs.writeFileSync(CONTAINER_FILE, CONTAINER_NAME, { encoding: "utf8", mode: 0o600 });

    console.log(`\n[integration] PostgreSQL 16 prêt sur 127.0.0.1:${hostPort}.`);
  } catch (error) {
    const cleanupErrors: unknown[] = [];
    if (containerStarted) {
      const cleanup = spawnSync("docker", ["rm", "-f", CONTAINER_NAME], { encoding: "utf8" });
      if (cleanup.status !== 0) {
        cleanupErrors.push(new Error(`Nettoyage du conteneur impossible : ${cleanup.stderr ?? ""}`));
      }
    }
    for (const file of [ENV_FILE, CONTAINER_FILE]) {
      try {
        removeFileIfPresent(file);
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError);
      }
    }
    if (cleanupErrors.length > 0) {
      throw new AggregateError([error, ...cleanupErrors], "Échec de l'initialisation et du nettoyage du test", {
        cause: error,
      });
    }
    throw error;
  }
}
