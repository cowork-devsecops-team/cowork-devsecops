#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

PUBLIC_IP="${1:?Public IP required}"
BASE="/opt/cowork/pki"

install -d -m 0700 "$BASE"

if [ -e "$BASE/https" ] || [ -e "$BASE/postgresql" ]; then
    echo "PKI already exists - refusing overwrite"
    exit 1
fi

WORK="$(mktemp -d "$BASE/.generate.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

generate_pki() {
    local NAME="$1"
    local CN="$2"
    local SAN="$3"
    local DIR="$WORK/$NAME"

    install -d -m 0700 "$DIR"

    echo "=== GENERATION CA : $NAME ==="

    openssl genpkey -algorithm RSA \
        -pkeyopt rsa_keygen_bits:3072 \
        -out "$DIR/ca.key" 2>/dev/null

    openssl req -new -x509 -sha256 \
        -key "$DIR/ca.key" \
        -days 365 \
        -subj "/CN=CoWork Staging $NAME CA" \
        -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
        -addext "keyUsage=critical,keyCertSign,cRLSign" \
        -out "$DIR/ca.crt"

    echo "=== GENERATION SERVER : $NAME ==="

    openssl genpkey -algorithm RSA \
        -pkeyopt rsa_keygen_bits:3072 \
        -out "$DIR/server.key" 2>/dev/null

    openssl req -new -sha256 \
        -key "$DIR/server.key" \
        -subj "/CN=$CN" \
        -out "$DIR/server.csr"

    cat > "$DIR/server.ext" <<EOF
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=$SAN
EOF

    openssl x509 -req -sha256 \
        -in "$DIR/server.csr" \
        -CA "$DIR/ca.crt" \
        -CAkey "$DIR/ca.key" \
        -CAcreateserial \
        -days 90 \
        -extfile "$DIR/server.ext" \
        -out "$DIR/server.crt"

    chmod 0600 "$DIR/"*.key
    chmod 0644 "$DIR/"*.crt

    rm -f "$DIR/server.csr" "$DIR/server.ext"

    openssl verify -purpose sslserver \
        -CAfile "$DIR/ca.crt" \
        "$DIR/server.crt"

    openssl x509 -in "$DIR/server.crt" \
        -noout -dates -ext subjectAltName

    echo "$NAME : PASS"
}

generate_pki \
    "https" \
    "cowork-staging" \
    "IP:$PUBLIC_IP,DNS:localhost,IP:127.0.0.1"

generate_pki \
    "postgresql" \
    "db" \
    "DNS:db"

openssl verify \
    -CAfile "$WORK/https/ca.crt" \
    -verify_ip "$PUBLIC_IP" \
    "$WORK/https/server.crt"

openssl verify \
    -CAfile "$WORK/postgresql/ca.crt" \
    -verify_hostname db \
    "$WORK/postgresql/server.crt"

mv "$WORK/https" "$BASE/https"
mv "$WORK/postgresql" "$BASE/postgresql"

echo "=== PRIVATE KEY PERMISSIONS ==="

stat -c '%a %U %n' "$BASE/"*/*.key

echo "=== GENERATION PKI : SUCCESS ==="