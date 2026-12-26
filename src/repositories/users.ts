import type { AuthRole } from "../middleware/requireAuth";

/**
 * Contrat du store utilisateur, indépendant du moteur de persistance.
 *
 * Implémentations : PgUsersRepository (production) et InMemoryUsersRepository
 * (tests/dev sans DATABASE_URL). PostgreSQL est la seule persistance durable.
 */
export interface UserAccount {
  id: string;
  email: string;
  name: string | null;
  passwordHash: string;
  role: AuthRole;
  failedLogins: number;
  lockedUntil: Date | null;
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
  recordLoginFailure(id: string, maxAttempts: number, lockSeconds: number): Promise<void>;
  resetLoginFailures(id: string): Promise<void>;
}

/** Erreur métier : l'email est déjà pris (violation d'unicité). */
export class EmailExistsError extends Error {
  constructor() {
    super(`Un compte existe déjà avec cet email`);
    this.name = "EmailExistsError";
  }
}
