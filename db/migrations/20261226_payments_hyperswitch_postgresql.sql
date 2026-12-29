-- [SÉCURITÉ : migration additive paiement PostgreSQL]
-- Adapte la table payments et ajoute payment_webhook_events sans toucher aux autres tables.
-- Ne contient aucun secret ni donnée bancaire.

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS currency CHAR(3) NOT NULL DEFAULT 'MAD',
  ADD COLUMN IF NOT EXISTS checkout_url TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE payments ALTER COLUMN provider_ref DROP NOT NULL;
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_status_check;
ALTER TABLE payments
  ADD CONSTRAINT payments_status_check
  CHECK (status IN ('pending', 'succeeded', 'failed'));

CREATE UNIQUE INDEX IF NOT EXISTS payments_provider_ref_unique
  ON payments(provider_ref) WHERE provider_ref IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS payments_one_pending_per_booking
  ON payments(booking_id) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  event_id    TEXT PRIMARY KEY,
  payment_id  UUID NOT NULL REFERENCES payments(id),
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
