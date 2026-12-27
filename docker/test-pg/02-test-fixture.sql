-- =============================================================================
-- TEST-ONLY INITIALIZATION — QR PostgreSQL integration suite (Role B)
-- =============================================================================
-- Runs inside the ephemeral cowork-test-pg container AFTER the official
-- db/init/01-schema.sql (mounted as /docker-entrypoint-initdb.d/01-schema.sql,
-- db/init/02-roles.sh as .../02-roles.sh, and this file as
-- .../03-test-fixture.sql: scripts run in name order).
-- Never executed against the production or local development database.
-- =============================================================================

-- Seeded fixture required by the official schema constraints:
-- bookings.user_id and bookings.space_id are NOT NULL foreign keys, so the
-- user and the space must exist before the booking row.
INSERT INTO users (id, email, password_hash)
VALUES ('22222222-2222-4222-8222-222222222222',
        'qr-integration@cowork.test',
        '$argon2id$integration-fixture-not-a-real-hash')
ON CONFLICT (id) DO NOTHING;

INSERT INTO users (id, email, password_hash)
VALUES ('55555555-5555-4555-8555-555555555555',
        'booking-owner@cowork.test',
        '$argon2id$integration-fixture-not-a-real-hash'),
       ('66666666-6666-4666-8666-666666666666',
        'booking-other@cowork.test',
        '$argon2id$integration-fixture-not-a-real-hash')
ON CONFLICT (id) DO NOTHING;

INSERT INTO spaces (id, name, capacity, price_per_hour_cents)
SELECT '33333333-3333-4333-8333-333333333333',
       'Integration QR room',
       1,
       100
WHERE NOT EXISTS (SELECT 1 FROM spaces WHERE id = '33333333-3333-4333-8333-333333333333');

INSERT INTO availabilities (space_id, starts_at, ends_at)
SELECT '33333333-3333-4333-8333-333333333333',
       TIMESTAMPTZ '2030-01-01 09:00:00+00',
       TIMESTAMPTZ '2030-01-01 17:00:00+00'
WHERE NOT EXISTS (
  SELECT 1 FROM availabilities
  WHERE space_id = '33333333-3333-4333-8333-333333333333'
    AND starts_at = TIMESTAMPTZ '2030-01-01 09:00:00+00'
    AND ends_at = TIMESTAMPTZ '2030-01-01 17:00:00+00'
);

-- Booking consumed by the QR integration suite: fixed UUID read by
-- tests/integration/qr-scan-pg.test.ts (BOOKING_ID) and already present
-- when the suite starts. status 'paid' and ends_at > starts_at satisfy the
-- official bookings CHECK constraints; total_cents is server-side data only.
INSERT INTO bookings (id, user_id, space_id, starts_at, ends_at, status, total_cents)
VALUES ('44444444-4444-4444-8444-444444444444',
        '22222222-2222-4222-8222-222222222222',
        '33333333-3333-4333-8333-333333333333',
        TIMESTAMPTZ '2030-01-01 09:00:00+00',
        TIMESTAMPTZ '2030-01-01 10:00:00+00',
        'paid',
        100)
ON CONFLICT (id) DO NOTHING;
