#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

ACR_NAME="acrcoworke44eea00df2c"
ACR_SERVER="${ACR_NAME}.azurecr.io"

IMAGE="${1:?Image digest required}"

if [[ ! "$IMAGE" =~ ^acrcoworke44eea00df2c\.azurecr\.io/cowork-api@sha256:[a-f0-9]{64}$ ]]; then
    echo "ERROR: Invalid image reference"
    exit 1
fi

WORK_DIR="$(mktemp -d /dev/shm/cowork-pull.XXXXXX)"

export AZURE_CONFIG_DIR="$WORK_DIR/azure"
export DOCKER_CONFIG="$WORK_DIR/docker"

mkdir -p "$AZURE_CONFIG_DIR" "$DOCKER_CONFIG"

cleanup() {
    docker logout "$ACR_SERVER" >/dev/null 2>&1 || true
    rm -rf -- "$WORK_DIR"
}

trap cleanup EXIT

echo "===== MANAGED IDENTITY ====="

az login --identity --allow-no-subscriptions --output none

az account show --query user.type -o tsv

echo "===== ACR LOGIN ====="

az acr login --name "$ACR_NAME"

echo "===== IMAGE PULL ====="

docker pull "$IMAGE"

echo "===== IMAGE VERIFICATION ====="

docker image inspect "$IMAGE" \
    --format '{{range .RepoDigests}}{{println .}}{{end}}' |
    grep -Fx "$IMAGE"

docker image inspect "$IMAGE" \
    --format 'Runtime user: {{.Config.User}}'

test "$(docker image inspect "$IMAGE" --format '{{.Config.User}}')" = "node"

echo "ACR_PULL_BY_DIGEST_SUCCESS"