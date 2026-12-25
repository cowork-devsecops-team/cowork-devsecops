#!/bin/sh
set -eu
umask 077

echo "===== POSTGRESQL NON-ROOT TLS ====="

test "$(id -u)" = "70"
test "$(id -g)" = "70"

test -r /tls-input/server.crt
test -r /tls-input/server.key
test -w /run/postgresql-tls

cp /tls-input/server.crt /run/postgresql-tls/server.crt
cp /tls-input/server.key /run/postgresql-tls/server.key

chmod 0644 /run/postgresql-tls/server.crt
chmod 0600 /run/postgresql-tls/server.key

test "$(stat -c '%u' /run/postgresql-tls/server.key)" = "70"
test "$(stat -c '%a' /run/postgresql-tls/server.key)" = "600"

echo "===== TLS CERTIFICATE PERMISSIONS ====="

ls -ln /run/postgresql-tls

echo "POSTGRESQL_NONROOT_TLS_READY"

exec /usr/local/bin/docker-entrypoint.sh "$@"