#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

BACKUP="/opt/cowork/backups/pre-nonroot-$(date -u +%Y%m%d-%H%M%S)"

install -d -m 0700 /opt/cowork/backups
install -d -m 0700 "$BACKUP"

db_container=$(docker ps -q \
    --filter "label=com.docker.compose.project=cowork-staging" \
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

echo "===== CONFIGURATION BACKUP ====="

cd /opt/cowork/app

tar -czf "$BACKUP/deployment-config.tar.gz" \
    docker-compose.yml \
    docker-compose.tls.yml \
    docker-compose.postgresql-tls.yml \
    docker-compose.azure.yml \
    db/init \
    db/tls/postgresql.conf \
    db/tls/pg_hba.conf \
    db/tls/start-tls.sh \
    infra/azure/deploy/nginx.conf

tar -tzf "$BACKUP/deployment-config.tar.gz" > /dev/null

echo "Configuration archive: PASS"

echo "===== CURRENT IMAGES ====="

docker ps \
    --filter "label=com.docker.compose.project=cowork-staging" \
    --format '{{.Names}} {{.Image}}' \
    > "$BACKUP/previous-images.txt"

cat "$BACKUP/previous-images.txt"

echo "===== BACKUP INTEGRITY ====="

cd "$BACKUP"

sha256sum cowork.dump deployment-config.tar.gz previous-images.txt \
    > SHA256SUMS

sha256sum -c SHA256SUMS

stat -c '%a %U:%G %s bytes %n' \
    cowork.dump deployment-config.tar.gz SHA256SUMS

echo "Backup directory: $BACKUP"

echo "STAGING_BACKUP_SUCCESS"