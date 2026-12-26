import type { Pool } from "pg";
import type { AuthRole } from "../middleware/requireAuth";
import {
  EmailExistsError,
  type CreateUserInput,
  type UsersRepository,
} from "./users";

export { EmailExistsError } from "./users";

/**
 * Ligne `users` PostgreSQL telle que stockée par db/init/01-schema.sql.
 *
 * Le schéma PG ne contient PAS de colonne `name` (contrairement à la table
 * SQLite du Rôle A) : ce champ est donc absent de PgUser. Son sort (ajout
 * d'une colonne ou abandon du champ) est une décision en attente de Mohamed.
 * De même, `password_hash` est un TEXT opaque : le format du haché (bcrypt
 * côté A aujourd'hui) n'est pas imposé par la base et reste à trancher.
 */
export interface PgUser {
  id: string;
  email: string;
  passwordHash: string;
  role: AuthRole;
  failedLogins: number;
  lockedUntil: Date | null;
  createdAt: Date;
}

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  role: string;
  failed_logins: number;
  locked_until: Date | null;
  created_at: Date;
}

const USER_COLUMNS =
  "id, email, password_hash, role, failed_logins, locked_until, created_at";

function hasPgCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error
    && (error as { code: unknown }).code === code;
}

function isAuthRole(value: string): value is AuthRole {
  return value === "user" || value === "manager";
}

function mapUser(row: UserRow): PgUser {
  if (!isAuthRole(row.role)) {
    // Une valeur hors CHECK ne devrait jamais arriver ; on refuse de la propager.
    throw new Error(`Role utilisateur invalide en base : ${row.role}`);
  }
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    failedLogins: row.failed_logins,
    lockedUntil: row.locked_until,
    createdAt: row.created_at,
  };
}

/**
 * Repository PostgreSQL des utilisateurs, calqué sur les seules opérations
 * que le code Auth du Rôle A utilise aujourd'hui sur la table SQLite `users` :
 * recherche par id (requireAuth, /me) et par email (login), création
 * (register). Aucune écriture de mot de passe en clair : le hash est fourni
 * par l'appelant et stocké tel quel dans `password_hash` (TEXT).
 *
 * Le Pool est injecté (créé une fois dans server.ts) : ce repository ne
 * crée pas de connexion lui-même.
 */
export class PgUsersRepository implements UsersRepository {
  constructor(private readonly pool: Pool) {}

  /**
   * Cherche un utilisateur par UUID. Un identifiant mal formé (non UUID)
   * produit une erreur PostgreSQL 22P02 : elle est traduite en `undefined`
   * (utilisateur introuvable → 401 côté auth), jamais propagée en 500.
   */
  async findById(id: string): Promise<PgUser | undefined> {
    try {
      const result = await this.pool.query<UserRow>(
        `SELECT ${USER_COLUMNS} FROM users WHERE id = $1::uuid`,
        [id],
      );
      const row = result.rows[0];
      return row ? mapUser(row) : undefined;
    } catch (error) {
      if (hasPgCode(error, "22P02")) return undefined;
      throw error;
    }
  }

  /** Cherche un utilisateur par email (comparaison exacte, index UNIQUE). */
  async findByEmail(email: string): Promise<PgUser | undefined> {
    const result = await this.pool.query<UserRow>(
      `SELECT ${USER_COLUMNS} FROM users WHERE email = $1`,
      [email],
    );
    const row = result.rows[0];
    return row ? mapUser(row) : undefined;
  }

  /**
   * Crée un utilisateur. `passwordHash` doit déjà être haché par l'appelant
   * (bcrypt côté A) — jamais de clair ici. `role` est restreint par le CHECK
   * SQL à 'user' | 'manager'. Une violation d'unicité sur email lève
   * EmailExistsError (équivalent du 409 email_exists de la route register).
   * `input.name` est accepté par le contrat mais ignoré : la table PG
   * `users` ne possède pas de colonne `name` (écart en attente de Mohamed).
   */
  async create(input: CreateUserInput): Promise<PgUser> {
    try {
      const result = await this.pool.query<UserRow>(
        `INSERT INTO users (email, password_hash, role)
         VALUES ($1, $2, $3)
         RETURNING ${USER_COLUMNS}`,
        [input.email, input.passwordHash, input.role],
      );
      const row = result.rows[0];
      if (!row) throw new Error("INSERT users : aucune ligne retournée");
      return mapUser(row);
    } catch (error) {
      if (hasPgCode(error, "23505")) throw new EmailExistsError();
      throw error;
    }
  }
}
