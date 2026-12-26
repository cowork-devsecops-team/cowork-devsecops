import type { AuthRole } from "../middleware/requireAuth";

/**
 * Contrat du store utilisateur, indépendant du moteur de persistance.
 *
 * Deux implémentations :
 * - PgUsersRepository (production, PostgreSQL — source unique convenue) ;
 * - SqliteUsersRepository (tests unitaires et dev sans DATABASE_URL).
 *
 * `name` est optionnel : la table PG `users` ne possède pas cette colonne
 * (écart avec le schéma SQLite de Role A — décision Mohamed en attente).
 * Quand le store est PostgreSQL, `name` vaut undefined et n'apparaît pas
 * dans les réponses publiques.
 */
export interface UserAccount {
  id: string;
  email: string;
  name?: string | null;
  passwordHash: string;
  role: AuthRole;
}

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  role: AuthRole;
  name?: string | null;
}

export interface UsersRepository {
  findById(id: string): Promise<UserAccount | undefined>;
  findByEmail(email: string): Promise<UserAccount | undefined>;
  create(input: CreateUserInput): Promise<UserAccount>;
}

/** Erreur métier : l'email est déjà pris (violation d'unicité). */
export class EmailExistsError extends Error {
  constructor() {
    super(`Un compte existe déjà avec cet email`);
    this.name = "EmailExistsError";
  }
}
