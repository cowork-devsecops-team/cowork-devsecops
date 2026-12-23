-- =============================================================================
-- TEST-ONLY INITIALIZATION — QR PostgreSQL integration suite (Role B)
-- =============================================================================
-- Runs inside the ephemeral cowork-test-pg container AFTER the official
-- db/init/01-schema.sql (mounted as /docker-entrypoint-initdb.d/01-schema.sql,
-- this file as .../02-test-fixture.sql: scripts run in name order).
-- Never executed against the production or local development database.
-- =============================================================================

-- Application role for tests only: same principle as db/init/02-roles.sh,
-- narrowed to the ephemeral test database. Password is a disposable fixture
-- bound to this container; never reuse it anywhere else.
CREATE ROLE cowork_app LOGIN PASSWORD 'cowork_test_pwd'
  NOSUPERUSER NOCREATEDB NOCREATEROLE;
GRANT CONNECT ON DATABASE cowork_test TO cowork_app;
GRANT USAGE ON SCHEMA public TO cowork_app;

-- Least privilege for the QR anti-replay repository:
-- INSERT (+ SELECT, required by INSERT ... RETURNING) on qr_scans only.
-- UPDATE and DELETE are intentionally NOT granted: the integration suite
-- asserts that cowork_app gets SQLSTATE 42501 for both.
GRANT INSERT, SELECT ON qr_scans TO cowork_app;

-- Seeded fixture required by the official schema constraints:
-- bookings.user_id and bookings.space_id are NOT NULL foreign keys, so the
-- user and the space must exist before the booking row.
INSERT INTO users (id, email, password_hash)
VALUES ('22222222-2222-4222-8222-222222222222',
        'qr-integration@cowork.test',
        '$argon2id$integration-fixture-not-a-real-hash')
ON CONFLICT (id) DO NOTHING;

INSERT INTO spaces (id, name, capacity, price_per_hour_cents)
SELECT '33333333-3333-4333-8333-333333333333',
       'Integration QR room',
       1,
       100
WHERE NOT EXISTS (SELECT 1 FROM spaces WHERE id = '33333333-3333-4333-8333-333333333333');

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
