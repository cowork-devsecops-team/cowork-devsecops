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

echo "===== DATABASE BACKUP ====="

docker exec "$db_container" sh -ec '
    export PGPASSWORD="$POSTGRES_PASSWORD"
    exec pg_dump -U cowork_admin -d cowork -Fc
' > "$BACKUP/cowork.dump"

test -s "$BACKUP/cowork.dump"

chmod 0600 "$BACKUP/cowork.dump"

echo "===== BACKUP VALIDATION ====="

docker exec -i "$db_container" pg_restore --list \
    < "$BACKUP/cowork.dump" > "$BACKUP/restore-list.txt"

test -s "$BACKUP/restore-list.txt"

echo "Archive catalogue: PASS"

echo "===== ROW COUNTS (restore reference) ====="

# Table names and counts only: no row content is written.
docker exec "$db_container" sh -ec '
    export PGPASSWORD="$POSTGRES_PASSWORD"
    exec psql -U cowork_admin -d cowork -v ON_ERROR_STOP=1 -tA -F " " -c "
        SELECT t.relname, (xpath(\$\$/row/c/text()\$\$,
            query_to_xml(format(\$\$SELECT count(*) AS c FROM public.%I\$\$, t.relname),
            false, true, \$\$\$\$)))[1]::text
        FROM pg_class t JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = \$\$public\$\$ AND t.relkind = \$\$r\$\$
        ORDER BY t.relname"
' > "$BACKUP/row-counts.txt"

test -s "$BACKUP/row-counts.txt"

cat "$BACKUP/row-counts.txt"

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