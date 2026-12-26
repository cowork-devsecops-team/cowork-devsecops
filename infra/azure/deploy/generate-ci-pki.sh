#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

ROOT="${1:?Repository directory required}"
PKI="${2:?Temporary PKI directory required}"

ROOT="$(realpath "$ROOT")"

HTTPS_DIR="$ROOT/infra/nginx/certs"
PG_DIR="$ROOT/db/tls/certs"

for dir in "$PKI" "$HTTPS_DIR" "$PG_DIR"; do
    if [[ -e "$dir" ]]; then
        echo "ERROR: Refusing to overwrite existing directory: $dir" >&2
        exit 1
    fi
done

install -d -m 0700 "$PKI"

generate_certificate() {
    local name="$1"
    local cn="$2"
    local san="$3"
    local dir="$PKI/$name"

    install -d -m 0700 "$dir"

    openssl genpkey -algorithm RSA \
        -pkeyopt rsa_keygen_bits:3072 \
        -out "$dir/ca.key" 2>/dev/null

    openssl req -new -x509 -sha256 \
        -key "$dir/ca.key" \
        -days 2 \
        -subj "/CN=CoWork CI $name CA" \
        -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
        -addext "keyUsage=critical,keyCertSign,cRLSign" \
        -out "$dir/ca.crt"

    openssl genpkey -algorithm RSA \
        -pkeyopt rsa_keygen_bits:3072 \
        -out "$dir/server.key" 2>/dev/null

    openssl req -new -sha256 \
        -key "$dir/server.key" \
        -subj "/CN=$cn" \
        -out "$dir/server.csr"

    cat > "$dir/server.ext" <<EOF
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=$san
EOF

    openssl x509 -req -sha256 \
        -in "$dir/server.csr" \
        -CA "$dir/ca.crt" \
        -CAkey "$dir/ca.key" \
        -CAcreateserial \
        -days 2 \
        -extfile "$dir/server.ext" \
        -out "$dir/server.crt"

    openssl verify -purpose sslserver \
        -CAfile "$dir/ca.crt" \
        "$dir/server.crt"

    chmod 0600 "$dir/"*.key

    echo "$name certificate: PASS"
}

generate_certificate \
    https localhost \
    "DNS:localhost,IP:127.0.0.1"

generate_certificate \
    postgresql db \
    "DNS:db"

openssl verify \
    -CAfile "$PKI/https/ca.crt" \
    -verify_hostname localhost \
    "$PKI/https/server.crt"

openssl verify \
    -CAfile "$PKI/postgresql/ca.crt" \
    -verify_hostname db \
    "$PKI/postgresql/server.crt"

echo "===== INSTALL NONROOT CERTIFICATES ====="

sudo install -d -m 0700 -o 101 -g 101 "$HTTPS_DIR"
install -d -m 0700 "$PG_DIR"

sudo install -m 0644 -o 101 -g 101 \
    "$PKI/https/server.crt" "$HTTPS_DIR/server.crt"

sudo install -m 0600 -o 101 -g 101 \
    "$PKI/https/server.key" "$HTTPS_DIR/server.key"

sudo install -m 0644 -o 70 -g 70 \
    "$PKI/postgresql/server.crt" "$PG_DIR/server.crt"

sudo install -m 0600 -o 70 -g 70 \
    "$PKI/postgresql/server.key" "$PG_DIR/server.key"

install -m 0644 \
    "$PKI/postgresql/ca.crt" "$PG_DIR/ca.crt"

test "$(sudo stat -c '%u:%g:%a' "$HTTPS_DIR/server.key")" = "101:101:600"

test "$(sudo stat -c '%u:%g:%a' "$PG_DIR/server.key")" = "70:70:600"

echo "CI_TLS_KEY_PERMISSIONS_PASS"

rm -f "$PKI/https/ca.key"
rm -f "$PKI/postgresql/ca.key"

rm -f "$PKI/https/server.key"
rm -f "$PKI/postgresql/server.key"

echo "CI_CA_PRIVATE_KEYS_REMOVED"

echo "CI_PKI_GENERATION_SUCCESS"