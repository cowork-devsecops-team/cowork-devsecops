#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

APP_DIR="${COWORK_APP_DIR:-/opt/cowork/app}"
BACKUP_ROOT="${COWORK_BACKUP_ROOT:-/opt/cowork/backups}"
PROJECT="${COWORK_COMPOSE_PROJECT:-cowork-staging}"
BACKUP="$BACKUP_ROOT/pre-deploy-$(date -u +%Y%m%d-%H%M%S)"

install -d -m 0700 "$BACKUP_ROOT"
install -d -m 0700 "$BACKUP"

db_container=$(docker ps -q \
    --filter "label=com.docker.compose.project=$PROJECT" \
    --filter "label=com.docker.compose.service=db")

test -n "$db_container"

echo "===== DATABASE BACKUP (single consistent snapshot) ====="

# The row counts and the dump must describe the same database state, even if
# the application keeps writing. A REPEATABLE READ READ ONLY transaction exports
# its snapshot, counts the rows, and stays open while pg_dump reuses exactly
# that snapshot (--snapshot). Only table names and counts are written.
COUNT_SQL='SELECT t.relname, (xpath($$/row/c/text()$$, query_to_xml(format($$SELECT count(*) AS c FROM public.%I$$, t.relname), false, true, $$$$)))[1]::text FROM pg_class t JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = $$public$$ AND t.relkind = $$r$$ ORDER BY t.relname;'

coproc SNAP {
    docker exec -i "$db_container" sh -ec '
        export PGPASSWORD="$POSTGRES_PASSWORD"
        exec psql -U cowork_admin -d cowork -X -q -tA -F " " -v ON_ERROR_STOP=1
    '
}

snap_pid="$SNAP_PID"
snap_in="${SNAP[1]}"
snap_out="${SNAP[0]}"

stop_snapshot_session() {
    kill "$snap_pid" >/dev/null 2>&1 || true
}

trap stop_snapshot_session EXIT

printf '%s\n' \
    'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;' \
    'SELECT pg_export_snapshot();' >&"$snap_in"

read -r -t 30 snapshot <&"$snap_out"

[[ "$snapshot" =~ ^[0-9A-F]+-[0-9A-F]+-[0-9]+$ ]]

printf '%s\n' "$COUNT_SQL" "SELECT 'ROW_COUNTS_END';" >&"$snap_in"

: > "$BACKUP/row-counts.txt"

while IFS= read -r -t 60 line <&"$snap_out"; do
    [[ "$line" == "ROW_COUNTS_END" ]] && break
    printf '%s\n' "$line" >> "$BACKUP/row-counts.txt"
done

[[ "$line" == "ROW_COUNTS_END" ]]

test -s "$BACKUP/row-counts.txt"

docker exec -e SNAPSHOT="$snapshot" "$db_container" sh -ec '
    export PGPASSWORD="$POSTGRES_PASSWORD"
    exec pg_dump -U cowork_admin -d cowork -Fc --snapshot="$SNAPSHOT"
' > "$BACKUP/cowork.dump"

printf '%s\n' 'COMMIT;' >&"$snap_in"
exec {snap_in}>&-
wait "$snap_pid"
trap - EXIT

test -s "$BACKUP/cowork.dump"

chmod 0600 "$BACKUP/cowork.dump"

echo "Snapshot shared by row counts and dump: PASS"

cat "$BACKUP/row-counts.txt"

echo "===== BACKUP VALIDATION ====="

docker exec -i "$db_container" pg_restore --list \
    < "$BACKUP/cowork.dump" > "$BACKUP/restore-list.txt"

test -s "$BACKUP/restore-list.txt"

echo "Archive catalogue: PASS"

echo "===== CONFIGURATION BACKUP ====="

cd "$APP_DIR"

config_files=(
    docker-compose.yml
    docker-compose.tls.yml
    docker-compose.postgresql-tls.yml
    docker-compose.azure.yml
    db/init
    db/tls/postgresql.conf
    db/tls/pg_hba.conf
    infra/azure/deploy/nginx.conf
    infra/azure/deploy/start-postgresql-nonroot.sh
)

# Legacy entrypoint kept only if still present on the host.
if [[ -f db/tls/start-tls.sh ]]; then
    config_files+=(db/tls/start-tls.sh)
fi

tar -czf "$BACKUP/deployment-config.tar.gz" "${config_files[@]}"

tar -tzf "$BACKUP/deployment-config.tar.gz" > /dev/null

echo "Configuration archive: PASS"

echo "===== CURRENT IMAGES ====="

docker ps \
    --filter "label=com.docker.compose.project=$PROJECT" \
    --format '{{.Names}} {{.Image}}' \
    > "$BACKUP/previous-images.txt"

cat "$BACKUP/previous-images.txt"

echo "===== BACKUP INTEGRITY ====="

cd "$BACKUP"

chmod 0600 row-counts.txt restore-list.txt

sha256sum cowork.dump row-counts.txt deployment-config.tar.gz \
    previous-images.txt > SHA256SUMS

sha256sum -c SHA256SUMS

stat -c '%a %U:%G %s bytes %n' \
    cowork.dump row-counts.txt deployment-config.tar.gz SHA256SUMS

echo "Backup directory: $BACKUP"

echo "STAGING_BACKUP_SUCCESS"