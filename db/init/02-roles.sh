#!/bin/sh
# Crée cowork_app avec uniquement SELECT/INSERT/UPDATE/DELETE sur les tables.
set -e
: "${APP_DB_PASSWORD:?APP_DB_PASSWORD manquant}"
psql -v ON_ERROR_STOP=1 -v pw="$APP_DB_PASSWORD" --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
CREATE ROLE cowork_app LOGIN PASSWORD :'pw' NOSUPERUSER NOCREATEDB NOCREATEROLE;
GRANT CONNECT ON DATABASE cowork TO cowork_app;
GRANT USAGE ON SCHEMA public TO cowork_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO cowork_app;
REVOKE UPDATE, DELETE ON qr_scans FROM cowork_app;
SQL