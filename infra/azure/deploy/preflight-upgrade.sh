#!/usr/bin/env bash
set -euo pipefail

echo "===== CURRENT STAGING CONTAINERS ====="

docker ps --filter "label=com.docker.compose.project=cowork-staging" \
    --format "table {{.Names}}\t{{.Image}}\t{{.Status}}"

echo "===== POSTGRESQL DATA VOLUME ====="

db_container=$(docker ps -q \
    --filter "label=com.docker.compose.project=cowork-staging" \
    --filter "label=com.docker.compose.service=db")

test -n "$db_container"

docker exec "$db_container" \
    stat -c 'Owner=%u:%g Permissions=%a Path=%n' /var/lib/postgresql/data

docker exec "$db_container" id postgres

docker inspect "$db_container" \
    --format '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}Volume={{.Name}} Destination={{.Destination}}{{end}}{{end}}'

echo "===== POSTGRESQL READINESS ====="

docker exec "$db_container" pg_isready -U cowork_admin -d cowork

echo "===== AVAILABLE DISK SPACE ====="

df -h / /dev/shm

echo "===== DATA OWNERSHIP CHECK ====="

owner=$(docker exec "$db_container" stat -c '%u:%g' /var/lib/postgresql/data)

test "$owner" = "70:70"

echo "POSTGRESQL_DATA_OWNERSHIP_PASS"
echo "STAGING_UPGRADE_PREFLIGHT_SUCCESS"