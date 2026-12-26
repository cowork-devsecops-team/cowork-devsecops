#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

PKI="/opt/cowork/pki"
APP="/opt/cowork/app"

HTTPS_DIR="$APP/infra/nginx/certs"
PG_DIR="$APP/db/tls/certs"

echo "=== PREPARATION REPERTOIRES ==="

install -d -m 0700 "$APP"
install -d -m 0700 "$HTTPS_DIR"
install -d -m 0700 "$PG_DIR"

echo "=== INSTALLATION CERTIFICATS HTTPS ==="

install -m 0644 "$PKI/https/server.crt" "$HTTPS_DIR/server.crt"
install -m 0600 "$PKI/https/server.key" "$HTTPS_DIR/server.key"

echo "=== INSTALLATION CERTIFICATS POSTGRESQL ==="

install -m 0644 "$PKI/postgresql/server.crt" "$PG_DIR/server.crt"
install -m 0600 "$PKI/postgresql/server.key" "$PG_DIR/server.key"
install -m 0644 "$PKI/postgresql/ca.crt" "$PG_DIR/ca.crt"

echo "=== VERIFICATION CHAINES TLS ==="

openssl verify \
    -CAfile "$PKI/https/ca.crt" \
    "$HTTPS_DIR/server.crt"

openssl verify \
    -CAfile "$PG_DIR/ca.crt" \
    -verify_hostname db \
    "$PG_DIR/server.crt"

echo "=== VERIFICATION PERMISSIONS ==="

stat -c '%a %U %n' "$HTTPS_DIR/"* "$PG_DIR/"*

echo "=== ABSENCE DES CLES PRIVEES CA ==="

if find "$APP" -name ca.key -print -quit | grep -q .; then
    echo "CA private key detected : FAIL"
    exit 1
fi

echo "CA private keys excluded : PASS"

echo "=== PREPARATION CERTIFICATS : SUCCESS ==="