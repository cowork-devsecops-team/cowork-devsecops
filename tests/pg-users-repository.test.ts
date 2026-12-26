import type { Pool } from "pg";
import { EmailExistsError, PgUsersRepository } from "../src/repositories/pg-users";

const USER_ID = "77777777-7777-4777-8777-777777777777";

const userRow = {
  id: USER_ID,
  email: "user@cowork.ma",
  name: "Test",
  password_hash: "$2b$10$hashed-not-plaintext",
  role: "user",
  failed_logins: 0,
  locked_until: null,
  created_at: new Date("2042-01-01T00:00:00.000Z"),
};

function repositoryWithQuery(query: jest.Mock): PgUsersRepository {
  return new PgUsersRepository({ query } as unknown as Pool);
}

describe("PgUsersRepository.findById", () => {
  it("retourne l'utilisateur mappé quand la ligne existe", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [userRow], rowCount: 1 });
    const repo = repositoryWithQuery(query);

    const user = await repo.findById(USER_ID);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("FROM users WHERE id = $1::uuid"),
      [USER_ID],
    );
    expect(user).toEqual({
      id: USER_ID,
      email: "user@cowork.ma",
      name: "Test",
      passwordHash: "$2b$10$hashed-not-plaintext",
      role: "user",
      failedLogins: 0,
      lockedUntil: null,
      createdAt: userRow.created_at,
    });
  });

  it("retourne undefined quand aucun utilisateur n'existe", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [], rowCount: 0 });
    const repo = repositoryWithQuery(query);
    await expect(repo.findById(USER_ID)).resolves.toBeUndefined();
  });

  it("traduit une erreur 22P02 (UUID invalide) en undefined, pas en 500", async () => {
    const pgError = Object.assign(new Error("invalid input syntax for type uuid"), { code: "22P02" });
    const query = jest.fn().mockRejectedValue(pgError);
    const repo = repositoryWithQuery(query);
    await expect(repo.findById("pas-un-uuid")).resolves.toBeUndefined();
  });

  it("propage les autres erreurs PostgreSQL sans les masquer", async () => {
    const pgError = Object.assign(new Error("connection lost"), { code: "08006" });
    const query = jest.fn().mockRejectedValue(pgError);
    const repo = repositoryWithQuery(query);
    await expect(repo.findById(USER_ID)).rejects.toBe(pgError);
  });
});

describe("PgUsersRepository.findByEmail", () => {
  it("cherche par email avec paramètre lié", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [userRow], rowCount: 1 });
    const repo = repositoryWithQuery(query);

    const user = await repo.findByEmail("user@cowork.ma");

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("WHERE email = $1"),
      ["user@cowork.ma"],
    );
    expect(user?.id).toBe(USER_ID);
  });

  it("retourne undefined pour un email inconnu", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [], rowCount: 0 });
    const repo = repositoryWithQuery(query);
    await expect(repo.findByEmail("inconnu@cowork.ma")).resolves.toBeUndefined();
  });

  it("propage une erreur PostgreSQL inattendue sans la convertir", async () => {
    const pgError = Object.assign(new Error("connection lost"), { code: "08006" });
    const query = jest.fn().mockRejectedValue(pgError);
    const repo = repositoryWithQuery(query);
    await expect(repo.findByEmail("user@cowork.ma")).rejects.toBe(pgError);
  });
});

describe("PgUsersRepository.create", () => {
  it("insère email + hash + rôle et retourne la ligne créée", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [userRow], rowCount: 1 });
    const repo = repositoryWithQuery(query);

    const user = await repo.create({
      email: "user@cowork.ma",
      passwordHash: "$2b$10$hashed-not-plaintext",
      role: "user",
    });

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO users (email, name, password_hash, role)"),
      ["user@cowork.ma", null, "$2b$10$hashed-not-plaintext", "user"],
    );
    expect(user.role).toBe("user");
    expect(user.id).toBe(USER_ID);
  });

  it("traduit la violation d'unicité 23505 en EmailExistsError", async () => {
    const pgError = Object.assign(new Error("duplicate key value"), { code: "23505" });
    const query = jest.fn().mockRejectedValue(pgError);
    const repo = repositoryWithQuery(query);

    await expect(
      repo.create({ email: "user@cowork.ma", passwordHash: "h", role: "user" }),
    ).rejects.toBeInstanceOf(EmailExistsError);
  });

  it("propage les autres erreurs sans les convertir", async () => {
    const pgError = Object.assign(new Error("connection lost"), { code: "08006" });
    const query = jest.fn().mockRejectedValue(pgError);
    const repo = repositoryWithQuery(query);

    await expect(
      repo.create({ email: "user@cowork.ma", passwordHash: "h", role: "user" }),
    ).rejects.toBe(pgError);
  });

  it("propage la violation de CHECK 23514 brute (rôle hors contrat), pas EmailExistsError", async () => {
    const pgError = Object.assign(new Error("new row violates check constraint"), { code: "23514" });
    const query = jest.fn().mockRejectedValue(pgError);
    const repo = repositoryWithQuery(query);

    await expect(
      repo.create({ email: "user@cowork.ma", passwordHash: "h", role: "admin" as never }),
    ).rejects.toBe(pgError);
  });

  it("refuse une ligne retournée avec un rôle hors CHECK", async () => {
    const badRow = { ...userRow, role: "admin" };
    const query = jest.fn().mockResolvedValue({ rows: [badRow], rowCount: 1 });
    const repo = repositoryWithQuery(query);

    await expect(repo.findById(USER_ID)).rejects.toThrow(/Role utilisateur invalide/);
  });

  // [TEST : verrouillage PostgreSQL] Les paramètres de seuil restent liés à la requête.
  it("met à jour les échecs et réinitialise le verrou avec des requêtes paramétrées", async () => {
    const query = jest.fn()
      .mockResolvedValueOnce({ rows: [{ id: USER_ID }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 });
    const repo = repositoryWithQuery(query);

    await repo.recordLoginFailure(USER_ID, 5, 900);
    await repo.resetLoginFailures(USER_ID);

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("failed_logins + 1 >= $2"),
      [USER_ID, 5, 900],
    );
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("failed_logins = 0, locked_until = NULL"),
      [USER_ID],
    );
  });
});
