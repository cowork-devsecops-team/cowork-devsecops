#!/bin/sh
set -eu

echo "=== Preparing PostgreSQL TLS certificates ==="

mkdir -p /run/postgresql-tls

cp /tls-input/server.crt /run/postgresql-tls/server.crt
cp /tls-input/server.key /run/postgresql-tls/server.key

chown postgres:postgres /run/postgresql-tls
chmod 0700 /run/postgresql-tls

chown postgres:postgres /run/postgresql-tls/server.crt
chown postgres:postgres /run/postgresql-tls/server.key

chmod 0644 /run/postgresql-tls/server.crt
chmod 0600 /run/postgresql-tls/server.key

echo "=== Certificate permissions ==="

ls -ln /run/postgresql-tls

echo "=== Starting PostgreSQL ==="

exec /usr/local/bin/docker-entrypoint.sh "$@"
