import path from "path";
import Database from "better-sqlite3";
import { config } from "./config";
import type { AuthRole } from "./middleware/requireAuth";

export interface UserRow {
  id: string;
  email: string;
  name: string | null;
  passwordHash: string;
  role: AuthRole;
}

const dbPath = config.nodeEnv === "test" ? ":memory:" : path.resolve(config.databasePath);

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

  -- [SÉCURITÉ : persistance des réservations] Les réservations et paiements survivent aux redémarrages.
  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    space_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    starts_at TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    price_cents INTEGER NOT NULL CHECK (price_cents > 0),
    currency TEXT NOT NULL CHECK (length(currency) = 3),
    status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'cancelled'))
  );
  CREATE INDEX IF NOT EXISTS bookings_user_id_idx ON bookings(user_id);
  CREATE INDEX IF NOT EXISTS bookings_slot_idx ON bookings(space_id, starts_at, ends_at);

  -- [SÉCURITÉ : idempotence paiement] Les contraintes empêchent les doublons côté base.
  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    idempotency_key_hash TEXT NOT NULL UNIQUE,
    provider_payment_id TEXT NOT NULL UNIQUE,
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    currency TEXT NOT NULL CHECK (length(currency) = 3),
    status TEXT NOT NULL CHECK (status IN ('pending', 'succeeded', 'failed')),
    checkout_url TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS payments_booking_id_idx ON payments(booking_id, created_at);
  CREATE UNIQUE INDEX IF NOT EXISTS payments_one_pending_per_booking_idx
    ON payments(booking_id) WHERE status = 'pending';

  -- [SÉCURITÉ : anti-rejeu] Seul l'identifiant d'événement est conservé, jamais le corps du webhook.
  CREATE TABLE IF NOT EXISTS payment_webhook_events (
    event_id TEXT PRIMARY KEY,
    provider_payment_id TEXT NOT NULL,
    received_at TEXT NOT NULL
  );

  -- [SÉCURITÉ : anti-rejeu QR] L'identifiant d'usage unique est stocké sans le jeton QR.
  CREATE TABLE IF NOT EXISTS qr_scans (
    jti TEXT PRIMARY KEY,
    scanned_at TEXT NOT NULL
  );
`);