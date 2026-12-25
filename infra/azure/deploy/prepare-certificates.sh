#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

PKI="/opt/cowork/pki"
APP="/opt/cowork/app"

HTTPS_DIR="$APP/infra/nginx/certs"
PG_DIR="$APP/db/tls/certs"

echo "===== PREPARATION REPERTOIRES ====="

install -d -m 0700 "$APP"
install -d -m 0700 -o 101 -g 101 "$HTTPS_DIR"
install -d -m 0700 "$PG_DIR"

echo "===== CERTIFICATS HTTPS ====="

install -m 0644 -o 101 -g 101 \
    "$PKI/https/server.crt" "$HTTPS_DIR/server.crt"

install -m 0600 -o 101 -g 101 \
    "$PKI/https/server.key" "$HTTPS_DIR/server.key"

echo "===== CERTIFICATS POSTGRESQL ====="

install -m 0644 -o 70 -g 70 \
    "$PKI/postgresql/server.crt" "$PG_DIR/server.crt"

install -m 0600 -o 70 -g 70 \
    "$PKI/postgresql/server.key" "$PG_DIR/server.key"

install -m 0644 \
    "$PKI/postgresql/ca.crt" "$PG_DIR/ca.crt"

echo "===== VERIFICATION TLS ====="

openssl verify \
    -CAfile "$PKI/https/ca.crt" \
    "$HTTPS_DIR/server.crt"

openssl verify \
    -CAfile "$PG_DIR/ca.crt" \
    -verify_hostname db \
    "$PG_DIR/server.crt"

echo "===== VERIFICATION PERMISSIONS ====="

test "$(stat -c '%u:%g:%a' "$HTTPS_DIR/server.key")" = "101:101:600"
test "$(stat -c '%u:%g:%a' "$PG_DIR/server.key")" = "70:70:600"

stat -c '%a %u:%g %n' "$HTTPS_DIR/"* "$PG_DIR/"*

echo "===== ABSENCE DES CLES PRIVEES CA ====="

if find "$APP" -name ca.key -print -quit | grep -q .; then
    echo "CA private key detected : FAIL"
    exit 1
fi

echo "CA private keys excluded : PASS"

echo "NONROOT_CERTIFICATES_PREPARATION_SUCCESS"