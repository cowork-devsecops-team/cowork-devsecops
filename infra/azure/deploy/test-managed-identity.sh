#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

VAULT="kvcoworke44eea00df2c"
ACR="acrcoworke44eea00df2c"

export AZURE_CONFIG_DIR="$(mktemp -d /dev/shm/cowork-azure.XXXXXX)"
export DOCKER_CONFIG="$(mktemp -d /dev/shm/cowork-docker.XXXXXX)"

trap 'rm -rf "$AZURE_CONFIG_DIR" "$DOCKER_CONFIG"' EXIT

echo "=== AUTHENTIFICATION MANAGED IDENTITY ==="

az login --identity \
    --allow-no-subscriptions \
    --only-show-errors \
    --output none

echo "Managed Identity : PASS"

echo "=== TYPE IDENTITE ==="

az account show \
    --query "{IdentityType:user.type}" \
    --output table

echo "=== VERIFICATION ACCES KEY VAULT ==="

for NAME in \
    postgres-password \
    app-db-password \
    qr-signing-key \
    metrics-token
do
    VALUE="$(az keyvault secret show \
        --vault-name "$VAULT" \
        --name "$NAME" \
        --query value \
        --output tsv \
        --only-show-errors)"

    if [[ "$VALUE" =~ ^[0-9a-fA-F]{64}$ ]]; then
        echo "$NAME : PASS"
    else
        echo "$NAME : FAIL"
        exit 1
    fi

    unset VALUE
done

echo "=== AUTHENTIFICATION ACR ==="

az acr login \
    --name "$ACR" \
    --only-show-errors

echo "ACR authentication : PASS"

echo "=== DECONNEXION ACR ==="

docker logout "$ACR.azurecr.io"

echo "=== VALIDATION MANAGED IDENTITY : SUCCESS ==="