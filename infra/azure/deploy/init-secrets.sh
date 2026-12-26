#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

VAULT="${1:?Nom du Key Vault manquant}"

SECRET_FILE="$(mktemp /dev/shm/cowork-secret.XXXXXX)"
trap 'rm -f "$SECRET_FILE"' EXIT

for NAME in \
    postgres-password \
    app-db-password \
    qr-signing-key \
    metrics-token
do
    echo "=== SECRET : $NAME ==="

    EXISTING="$(az keyvault secret list \
        --vault-name "$VAULT" \
        --query "[?name=='$NAME'].name" \
        -o tsv \
        --only-show-errors)"

    if [ -n "$EXISTING" ]; then
        echo "$NAME : EXISTS - SKIPPED"
        continue
    fi

    openssl rand -hex 32 | tr -d '\n' > "$SECRET_FILE"

    test "$(wc -c < "$SECRET_FILE")" -eq 64

    az keyvault secret set \
        --vault-name "$VAULT" \
        --name "$NAME" \
        --file "$SECRET_FILE" \
        --encoding utf-8 \
        --content-type "application-secret" \
        --only-show-errors \
        --output none

    truncate -s 0 "$SECRET_FILE"

    echo "$NAME : CREATED"
done

echo "=== CREATION SECRETS : SUCCESS ==="