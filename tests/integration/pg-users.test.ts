/**
 * Tests d'intégration PostgreSQL du PgUsersRepository.
 * La base éphémère est initialisée par integration/setup.ts avec le schéma
 * officiel (db/init/01-schema.sql) et le rôle applicatif cowork_app.
 * Aucun mot de passe en clair : seul un hash factice de test est stocké.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { Pool } from "pg";
import { EmailExistsError, PgUsersRepository } from "../../src/repositories/pg-users";

const DATABASE_URL = readDatabaseUrl();
const maybeDescribe = DATABASE_URL ? describe : describe.skip;

if (!DATABASE_URL) {
  console.warn(
    "[integration] skipped : lancer npm run test:integration pour exécuter " +
      "les tests PostgreSQL PgUsersRepository.",
  );
}

function readDatabaseUrl(): string | null {
  const envFile = path.resolve(__dirname, "../../.cowork-test-pg.env");
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin statique construit avec __dirname.
    return fs.readFileSync(envFile, "utf8").split(/\r?\n/)[0].trim();
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

const FAKE_HASH = "$2b$10$fakehashforintegrationtests-only";
const TEST_EMAIL = "pgusers-it@cowork.ma";

maybeDescribe("PgUsersRepository (PostgreSQL réel)", () => {
  let pool: Pool;
  let repo: PgUsersRepository;

  beforeAll(() => {
    pool = new Pool({ connectionString: DATABASE_URL ?? undefined });
    repo = new PgUsersRepository(pool);
  });

  afterAll(async () => {
    await pool.query("DELETE FROM users WHERE email LIKE 'pgusers-it%'");
    await pool.end();
  });

  it("crée un utilisateur et le retrouve par email puis par id", async () => {
    const created = await repo.create({
      email: TEST_EMAIL,
      passwordHash: FAKE_HASH,
      role: "user",
    });

    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created.email).toBe(TEST_EMAIL);
    expect(created.role).toBe("user");
    expect(created.failedLogins).toBe(0);
    expect(created.lockedUntil).toBeNull();
    expect(created.passwordHash).toBe(FAKE_HASH);

    const byEmail = await repo.findByEmail(TEST_EMAIL);
    expect(byEmail?.id).toBe(created.id);

    const byId = await repo.findById(created.id);
    expect(byId?.id).toBe(created.id);
    expect(byId?.role).toBe("user");
  });

  it("accepte le rôle manager (CHECK schema)", async () => {
    const created = await repo.create({
      email: "pgusers-it-manager@cowork.ma",
      passwordHash: FAKE_HASH,
      role: "manager",
    });
    expect(created.role).toBe("manager");
  });

  it("rejette un email en double avec EmailExistsError", async () => {
    await repo.create({ email: "pgusers-it-dup@cowork.ma", passwordHash: FAKE_HASH, role: "user" });
    await expect(
      repo.create({ email: "pgusers-it-dup@cowork.ma", passwordHash: FAKE_HASH, role: "user" }),
    ).rejects.toBeInstanceOf(EmailExistsError);
  });

  it("retourne undefined pour un email inconnu", async () => {
    await expect(repo.findByEmail("pgusers-it-absent@cowork.ma")).resolves.toBeUndefined();
  });

  it("retourne undefined pour un UUID inexistant", async () => {
    await expect(
      repo.findById("00000000-0000-4000-8000-000000000000"),
    ).resolves.toBeUndefined();
  });

  it("retourne undefined pour un id non-UUID au lieu de lever 22P02", async () => {
    await expect(repo.findById("pas-un-uuid")).resolves.toBeUndefined();
  });

  it("respecte les permissions cowork_app (CRUD users autorisé)", async () => {
    // Le pool de test se connecte en cowork_app : si GRANT manquait, tout
    // appel ci-dessus aurait déjà échoué. Vérification explicite du rôle.
    const result = await pool.query<{ current_user: string }>("SELECT current_user");
    expect(result.rows[0].current_user).toBe("cowork_app");
  });

  it("recherche par email de façon sensible à la casse (comportement exact)", async () => {
    // PostgreSQL `email = $1` est sensible à la casse et l'UNIQUE PG
    // distingue 'A@x' de 'a@x' : la recherche est exacte, sans folding.
    const created = await repo.create({
      email: "pgusers-it-Case@Cowork.MA",
      passwordHash: FAKE_HASH,
      role: "user",
    });

    const exact = await repo.findByEmail("pgusers-it-Case@Cowork.MA");
    expect(exact?.id).toBe(created.id);

    await expect(repo.findByEmail("pgusers-it-case@cowork.ma")).resolves.toBeUndefined();
    await expect(repo.findByEmail("PGUSERS-IT-CASE@COWORK.MA")).resolves.toBeUndefined();
  });

  it("accepte un email différant seulement par la casse (UNIQUE exact)", async () => {
    // Conséquence directe du test précédent : deux emails qui ne diffèrent
    // que par la casse sont deux comptes distincts côté base. À signaler à
    // Mohamed : la normalisation (lowercase) relève de la route auth (A),
    // pas du repository.
    // Préfixe dédié : l'ILIKE de vérification ne doit pas compter les
    // emails des autres tests (la comparaison ILIKE est insensible à la casse).
    await repo.create({
      email: "pgusers-itc-case@cowork.ma",
      passwordHash: FAKE_HASH,
      role: "user",
    });
    const created = await repo.create({
      email: "pgusers-itc-CASE@cowork.ma",
      passwordHash: FAKE_HASH,
      role: "user",
    });
    expect(created.email).toBe("pgusers-itc-CASE@cowork.ma");

    const result = await pool.query<{ count: string }>(
      "SELECT count(*) AS count FROM users WHERE email ILIKE 'pgusers-itc-case@cowork.ma'",
    );
    expect(result.rows[0].count).toBe("2");
  });

  it("laisse le CHECK SQL rejeter un rôle invalide (23514 propagé, pas EmailExistsError)", async () => {
    await expect(
      // `role` est typé AuthRole : le cast simule une valeur hors contrat
      // pour vérifier que la contrainte CHECK de la base reste le dernier
      // rempart et que l'erreur n'est pas masquée en EmailExistsError.
      repo.create({
        email: "pgusers-it-badrole@cowork.ma",
        passwordHash: FAKE_HASH,
        role: "admin" as never,
      }),
    ).rejects.toMatchObject({ code: "23514" });
  });
});
