import path from "path";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";
import type { AuthRole } from "./middleware/requireAuth";

export interface UserRow {
  id: string;
  email: string;
  name: string | null;
  passwordHash: string;
  role: AuthRole;
}

const dbPath =
  process.env.NODE_ENV === "test"
    ? ":memory:"
    : path.join(process.cwd(), "cowork.sqlite");

export const db = new Database(dbPath);
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'manager'))
  );
`);

const seedUser = db.prepare(`
  INSERT OR IGNORE INTO users (id, email, name, password_hash, role)
  VALUES (?, ?, ?, ?, ?)
`);

seedUser.run(
  crypto.randomUUID(),
  "test@cowork.ma",
  "Compte Demo",
  bcrypt.hashSync("Password123!", 10),
  "user"
);