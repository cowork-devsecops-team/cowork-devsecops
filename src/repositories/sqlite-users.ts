import crypto from "crypto";
import { db } from "../db";
import type { AuthRole } from "../middleware/requireAuth";
import {
  EmailExistsError,
  type CreateUserInput,
  type UserAccount,
  type UsersRepository,
} from "./users";

interface UserRow {
  id: string;
  email: string;
  name: string | null;
  password_hash: string;
  role: string;
}

const USER_COLUMNS = "id, email, name, password_hash, role";

function isAuthRole(value: string): value is AuthRole {
  return value === "user" || value === "manager";
}

function mapUser(row: UserRow): UserAccount {
  if (!isAuthRole(row.role)) {
    throw new Error(`Role utilisateur invalide en base : ${row.role}`);
  }
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.password_hash,
    role: row.role,
  };
}

/**
 * Adaptateur SQLite du contrat UsersRepository.
 *
 * N'est chargé que pour les tests unitaires et le dev sans DATABASE_URL
 * (import différé dans auth-default.ts) : en production, PostgreSQL est la
 * source unique et ce module n'est jamais importé — la base cowork.sqlite
 * n'est donc ni créée ni ouverte au démarrage.
 */
export class SqliteUsersRepository implements UsersRepository {
  async findById(id: string): Promise<UserAccount | undefined> {
    const row = db
      .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`)
      .get(id) as UserRow | undefined;
    return row ? mapUser(row) : undefined;
  }

  async findByEmail(email: string): Promise<UserAccount | undefined> {
    const row = db
      .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE email = ?`)
      .get(email) as UserRow | undefined;
    return row ? mapUser(row) : undefined;
  }

  async create(input: CreateUserInput): Promise<UserAccount> {
    const id = crypto.randomUUID();
    try {
      db.prepare(
        "INSERT INTO users (id, email, name, password_hash, role) VALUES (?, ?, ?, ?, ?)"
      ).run(id, input.email, input.name ?? null, input.passwordHash, input.role);
    } catch (error) {
      if (
        typeof error === "object" && error !== null && "code" in error
        && error.code === "SQLITE_CONSTRAINT_UNIQUE"
      ) {
        throw new EmailExistsError();
      }
      throw error;
    }
    const created = await this.findById(id);
    if (!created) throw new Error("INSERT users : ligne introuvable après création");
    return created;
  }
}
