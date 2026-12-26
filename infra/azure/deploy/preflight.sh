#!/usr/bin/env bash
set -euo pipefail
set +x

cd /opt/cowork/app

echo "===== CONFIGURATION PERMISSIONS ====="

chmod 0700 /opt/cowork/app

chmod 0644 db/init/01-schema.sql
chmod 0755 db/init/02-roles.sh

chmod 0644 db/tls/postgresql.conf
chmod 0644 db/tls/pg_hba.conf
chmod 0755 db/tls/start-tls.sh

chmod 0644 infra/azure/deploy/nginx.conf

chmod 0600 docker-compose.yml
chmod 0600 docker-compose.tls.yml
chmod 0600 docker-compose.postgresql-tls.yml
chmod 0600 docker-compose.azure.yml

chmod 0755 db/init

echo "===== PRIVATE KEYS ====="

test "$(stat -c '%a' infra/nginx/certs/server.key)" = "600"
test "$(stat -c '%a' db/tls/certs/server.key)" = "600"

stat -c '%a %U:%G %n' \
    infra/nginx/certs/server.key \
    db/tls/certs/server.key

echo "===== CONFIGURATION FILES ====="

stat -c '%a %U:%G %n' \
    db/init/01-schema.sql \
    db/init/02-roles.sh \
    db/tls/postgresql.conf \
    db/tls/pg_hba.conf \
    db/tls/start-tls.sh \
    infra/azure/deploy/nginx.conf

echo "===== DOCKER SERVICES ====="

systemctl is-active docker
systemctl is-active walinuxagent

echo "===== EXISTING CONTAINERS ====="

docker ps -a --format 'table {{.Names}}\t{{.Status}}'

echo "===== DISK SPACE ====="

df -h / /dev/shm

echo "DEPLOYMENT_PREFLIGHT_SUCCESS"