/**
 * Tests d'intégration — PgScanStore avec PostgreSQL réel.
 *
 * Base : conteneur cowork-test-pg (port 5433), schéma provisoire (docker/test-pg/init.sql).
 * Rôle testé : cowork_app (INSERT + SELECT sur qr_scans, sans UPDATE ni DELETE).
 *
 * Chaque cas utilise une connexion indépendante via pool.query() :
 * après une erreur SQL (23503, 42501) PostgreSQL invalide la transaction en cours ;
 * les connexions distinctes évitent toute contamination entre les cas.
 */

import { Pool } from "pg";
import * as fs from "fs";
import * as path from "path";
import { PgScanStore, BookingNotFoundError } from "../../src/repositories/qr-scan";

// --- Helpers de configuration -------------------------------------------

/**
 * Lit l'URL de connexion écrite par globalSetup dans le fichier temporaire.
 * Retourne null si le fichier est absent : la suite est alors chargée par la
 * configuration unitaire (jest.config.js, roots=<rootDir>/tests), qui balaie
 * aussi tests/integration/. Dans ce cas la suite se met en skip explicite
 * plutôt que d'échouer : les tests d'intégration ne peuvent passer que via
 * npm run test:integration, qui démarre le conteneur PostgreSQL.
 */
function readDatabaseUrl(): string | null {
  const envFile = path.resolve(__dirname, "../../.cowork-test-pg.env");
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin statique construit avec __dirname, sans entrée utilisateur.
    return fs.readFileSync(envFile, "utf8").trim();
  } catch {
    return null;
  }
}

const DATABASE_URL = readDatabaseUrl();
// describe.skip si l'environnement d'intégration n'est pas démarré.
const maybeDescribe = DATABASE_URL ? describe : describe.skip;
if (!DATABASE_URL) {
  console.warn(
    "[integration] skipped : lancer npm run test:integration pour exécuter " +
      "tests/integration/qr-scan-pg.test.ts contre PostgreSQL.",
  );
}

// UUID de booking inséré comme fixture dans beforeAll.
const BOOKING_ID = "44444444-4444-4444-8444-444444444444";
// UUID inexistant : aucun booking avec cet identifiant n'est inséré.
const UNKNOWN_BOOKING_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";

// Préfixe unique par run pour éviter toute collision entre exécutions successives.
const RUN_ID = Date.now().toString(36);
function jti(suffix: string): string {
  return `integ-${RUN_ID}-${suffix}`;
}

// --- Pool partagé sur la durée de la suite -------------------------------

let pool: Pool;

maybeDescribe("PgScanStore — intégration PostgreSQL réelle", () => {
  beforeAll(async () => {
    pool = new Pool({ connectionString: DATABASE_URL as string });
    // Insertion du booking de test (fixture partagée par les cas 1–3).
    // ON CONFLICT DO NOTHING : idempotent si le booking existe déjà.
    await pool.query(
      "INSERT INTO bookings (id) VALUES ($1) ON CONFLICT DO NOTHING",
      [BOOKING_ID],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

// --- Cas d'intégration ---------------------------------------------------

  /**
   * Cas 1 : premier scan.
   * L'INSERT réussit, rowCount === 1 → markUsed retourne true.
   */
  it("cas 1 : premier scan retourne true", async () => {
    const store = new PgScanStore(pool);
    const result = await store.markUsed(jti("cas1"), BOOKING_ID);
    expect(result).toBe(true);
  });

  /**
   * Cas 2 : rejeu du même jti.
   * ON CONFLICT (jti) DO NOTHING → rowCount === 0 → markUsed retourne false.
   * Réutilise le même jti que le cas 1 (déjà inséré en base).
   */
  it("cas 2 : rejeu du même jti retourne false", async () => {
    const store = new PgScanStore(pool);
    // Première utilisation (si cas 1 n'a pas tourné, assure l'existence).
    await store.markUsed(jti("cas1"), BOOKING_ID);
    // Deuxième utilisation : doit retourner false.
    const result = await store.markUsed(jti("cas1"), BOOKING_ID);
    expect(result).toBe(false);
  });

  /**
   * Cas 3 : booking_id inexistant → erreur PostgreSQL 23503.
   * PgScanStore doit transformer 23503 en BookingNotFoundError.
   *
   * Note : après une erreur 23503, la connexion utilisée par pool.query()
   * reste utilisable (le driver pg ouvre une connexion par query en mode
   * non-transactionnel). Le cas suivant n'est pas affecté.
   */
  it("cas 3 : booking inexistant lève BookingNotFoundError (23503)", async () => {
    const store = new PgScanStore(pool);
    await expect(
      store.markUsed(jti("cas3"), UNKNOWN_BOOKING_ID),
    ).rejects.toBeInstanceOf(BookingNotFoundError);

    // Vérifie également le message : il contient l'identifiant concerné.
    await expect(
      store.markUsed(jti("cas3b"), UNKNOWN_BOOKING_ID),
    ).rejects.toMatchObject({
      name: "BookingNotFoundError",
      message: expect.stringContaining(UNKNOWN_BOOKING_ID),
    });
  });

  /**
   * Cas 4 : UPDATE interdit pour cowork_app.
   * PostgreSQL doit refuser avec le code 42501 (insufficient_privilege).
   * On utilise pool.query() directement (pas PgScanStore) pour tester la
   * permission de la base, indépendamment du code applicatif.
   *
   * Connexion séparée via un Pool dédié pour isoler l'erreur :
   * une erreur 42501 dans une transaction implicite n'affecte pas le pool
   * principal, mais utiliser un Pool distinct rend l'intention explicite.
   */
  it("cas 4 : UPDATE sur qr_scans refusé pour cowork_app (42501)", async () => {
    // Insère d'abord une ligne pour avoir quelque chose à tenter de modifier.
    const store = new PgScanStore(pool);
    await store.markUsed(jti("cas4-setup"), BOOKING_ID);

    await expect(
      pool.query(
        "UPDATE qr_scans SET jti = $1 WHERE jti = $2",
        [jti("cas4-modifie"), jti("cas4-setup")],
      ),
    ).rejects.toMatchObject({ code: "42501" });
  });

  /**
   * Cas 5 : DELETE interdit pour cowork_app.
   * Même logique que le cas 4.
   */
  it("cas 5 : DELETE sur qr_scans refusé pour cowork_app (42501)", async () => {
    // Insère d'abord une ligne pour avoir quelque chose à tenter de supprimer.
    const store = new PgScanStore(pool);
    await store.markUsed(jti("cas5-setup"), BOOKING_ID);

    await expect(
      pool.query(
        "DELETE FROM qr_scans WHERE jti = $1",
        [jti("cas5-setup")],
      ),
    ).rejects.toMatchObject({ code: "42501" });
  });
});
