-- Schéma CoWork (PostgreSQL 16). Aucune donnée de carte n'est stockée.
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL UNIQUE,
  name          TEXT,
  password_hash TEXT NOT NULL,                       -- Hash bcryptjs opaque, jamais en clair
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'manager')),
  failed_logins INT  NOT NULL DEFAULT 0,             -- limitation par compte
  locked_until  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE spaces (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  capacity      INT  NOT NULL CHECK (capacity > 0),
  price_per_hour_cents INT NOT NULL CHECK (price_per_hour_cents >= 0)
);

CREATE TABLE availabilities (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id  UUID NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at   TIMESTAMPTZ NOT NULL,
  CHECK (ends_at > starts_at)
);

CREATE TABLE bookings (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id),
  space_id    UUID NOT NULL REFERENCES spaces(id),
  starts_at   TIMESTAMPTZ NOT NULL,
  ends_at     TIMESTAMPTZ NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'paid', 'cancelled')),
  total_cents INT  NOT NULL CHECK (total_cents >= 0),  -- calculé côté serveur
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
-- Empêche la double réservation d'un même espace sur un créneau
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE bookings ADD CONSTRAINT no_double_booking
  EXCLUDE USING gist (space_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
  WHERE (status <> 'cancelled');

CREATE TABLE payments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id      UUID NOT NULL REFERENCES bookings(id),
  provider_ref    TEXT UNIQUE,                        -- null avant la création du checkout provider
  idempotency_key TEXT NOT NULL UNIQUE,               -- rejeu = un seul paiement
  amount_cents    INT  NOT NULL CHECK (amount_cents >= 0),
  currency        CHAR(3) NOT NULL DEFAULT 'MAD',
  status          TEXT NOT NULL CHECK (status IN ('pending', 'succeeded', 'failed')),
  checkout_url    TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX payments_one_pending_per_booking
  ON payments(booking_id) WHERE status = 'pending';

CREATE TABLE payment_webhook_events (
  event_id    TEXT PRIMARY KEY,
  payment_id  UUID NOT NULL REFERENCES payments(id),
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE refresh_tokens (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,                    -- haché, usage unique
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ
);

CREATE INDEX idx_bookings_user ON bookings(user_id);

-- Scans de QR : un jeton (jti) ne peut etre scanne qu'une seule fois (anti-rejeu)
CREATE TABLE qr_scans (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jti        TEXT NOT NULL,
  booking_id UUID NOT NULL REFERENCES bookings(id),
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT qr_scans_jti_unique UNIQUE (jti)
);
CREATE INDEX idx_qr_scans_booking ON qr_scans(booking_id);