import { randomUUID } from "node:crypto";
import type { UserAccount, CreateUserInput, UsersRepository } from "./users";
import { EmailExistsError } from "./users";

// [TEST : stockage local éphémère] Sans PostgreSQL, aucun fichier de base n'est créé.
export class InMemoryUsersRepository implements UsersRepository {
  private readonly usersById = new Map<string, UserAccount>();
  private readonly idsByEmail = new Map<string, string>();

  async findById(id: string): Promise<UserAccount | undefined> {
    const user = this.usersById.get(id);
    return user ? { ...user } : undefined;
  }

  async findByEmail(email: string): Promise<UserAccount | undefined> {
    const id = this.idsByEmail.get(email);
    const user = id ? this.usersById.get(id) : undefined;
    return user ? { ...user } : undefined;
  }

  async create(input: CreateUserInput): Promise<UserAccount> {
    if (this.idsByEmail.has(input.email)) throw new EmailExistsError();
    const user: UserAccount = {
      id: randomUUID(),
      email: input.email,
      name: input.name ?? null,
      passwordHash: input.passwordHash,
      role: input.role,
      failedLogins: 0,
      lockedUntil: null,
    };
    this.usersById.set(user.id, user);
    this.idsByEmail.set(user.email, user.id);
    return { ...user };
  }

  async setRole(id: string, role: UserAccount["role"]): Promise<boolean> {
    const user = this.usersById.get(id);
    if (!user) return false;
    this.usersById.set(id, { ...user, role });
    return true;
  }

  async recordLoginFailure(id: string, maxAttempts: number, lockSeconds: number): Promise<void> {
    const user = this.usersById.get(id);
    if (!user) return;
    const now = Date.now();
    const expired = user.lockedUntil !== null && user.lockedUntil.getTime() <= now;
    const failedLogins = expired ? 1 : user.failedLogins + 1;
    this.usersById.set(id, {
      ...user,
      failedLogins,
      lockedUntil: failedLogins >= maxAttempts
        ? new Date(now + lockSeconds * 1000)
        : expired ? null : user.lockedUntil,
    });
  }

  async resetLoginFailures(id: string): Promise<void> {
    const user = this.usersById.get(id);
    if (user) this.usersById.set(id, { ...user, failedLogins: 0, lockedUntil: null });
  }
}
