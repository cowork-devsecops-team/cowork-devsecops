#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

ACR_NAME="acrcoworke44eea00df2c"
ACR_SERVER="${ACR_NAME}.azurecr.io"
KV_NAME="kvcoworke44eea00df2c"

export API_IMAGE="${1:?API image digest required}"
export DB_IMAGE="${2:?PostgreSQL image digest required}"
export NGINX_IMAGE="${3:?Nginx image digest required}"

validate_image() {
    local image="$1"
    local repository="$2"

    if [[ "$image" != "$ACR_SERVER/$repository@"* ]]; then
        echo "ERROR: Invalid registry or repository: $repository" >&2
        return 1
    fi

    local digest="${image##*@}"

    if [[ ! "$digest" =~ ^sha256:[a-f0-9]{64}$ ]]; then
        echo "ERROR: Invalid digest: $repository" >&2
        return 1
    fi

    test "$image" = "$ACR_SERVER/$repository@$digest"
}

validate_image "$API_IMAGE" cowork-api
validate_image "$DB_IMAGE" cowork-postgres
validate_image "$NGINX_IMAGE" cowork-nginx

cd /opt/cowork/app

WORK_DIR="$(mktemp -d /dev/shm/cowork-deploy.XXXXXX)"

export AZURE_CONFIG_DIR="$WORK_DIR/azure"
export DOCKER_CONFIG="$WORK_DIR/docker"

mkdir -p "$AZURE_CONFIG_DIR" "$DOCKER_CONFIG"

cleanup() {
    unset POSTGRES_PASSWORD APP_DB_PASSWORD
    unset QR_SIGNING_KEY METRICS_TOKEN

    docker logout "$ACR_SERVER" >/dev/null 2>&1 || true

    rm -rf -- "$WORK_DIR"
}

trap cleanup EXIT

echo "===== MANAGED IDENTITY ====="

az login --identity --allow-no-subscriptions --output none

test "$(az account show --query user.type -o tsv)" = "servicePrincipal"

echo "Managed identity: PASS"

echo "===== ACR AUTHENTICATION ====="

az acr login --name "$ACR_NAME"

pull_and_verify() {
    local image="$1"
    local expected_user="$2"

    docker pull "$image" >/dev/null

    docker image inspect "$image" \
        --format '{{range .RepoDigests}}{{println .}}{{end}}' |
        grep -Fx "$image"

    local runtime_user

    runtime_user="$(docker image inspect "$image" \
        --format '{{.Config.User}}')"

    test "$runtime_user" = "$expected_user"

    echo "Runtime user: $runtime_user : PASS"
}

echo "===== PULL AND VERIFY IMAGES ====="

pull_and_verify "$API_IMAGE" node
pull_and_verify "$DB_IMAGE" 70:70
pull_and_verify "$NGINX_IMAGE" 101:101

echo "ALL_IMAGES_VERIFIED"

echo "===== KEY VAULT SECRETS ====="

get_secret() {
    local value

    value="$(az keyvault secret show \
        --vault-name "$KV_NAME" \
        --name "$1" \
        --query value \
        -o tsv)" || return 1

    if [[ ! "$value" =~ ^[a-f0-9]{64}$ ]]; then
        echo "ERROR: Invalid secret format: $1" >&2
        return 1
    fi

    printf '%s' "$value"
}

POSTGRES_PASSWORD="$(get_secret postgres-password)"
APP_DB_PASSWORD="$(get_secret app-db-password)"
QR_SIGNING_KEY="$(get_secret qr-signing-key)"
METRICS_TOKEN="$(get_secret metrics-token)"

export POSTGRES_PASSWORD APP_DB_PASSWORD
export QR_SIGNING_KEY METRICS_TOKEN

echo "postgres-password: PASS"
echo "app-db-password: PASS"
echo "qr-signing-key: PASS"
echo "metrics-token: PASS"

export POSTGRES_DB="cowork"
export STAGING_CORS_ORIGINS="${STAGING_CORS_ORIGINS:-https://localhost}"

COMPOSE=(
    docker compose
    --project-name cowork-staging
    -f docker-compose.yml
    -f docker-compose.tls.yml
    -f docker-compose.postgresql-tls.yml
    -f docker-compose.azure.yml
)

echo "===== CERTIFICATE PERMISSIONS ====="

test "$(stat -c '%u:%g:%a' infra/nginx/certs/server.key)" = "101:101:600"
test "$(stat -c '%u:%g:%a' db/tls/certs/server.key)" = "70:70:600"

echo "Certificate permissions: PASS"

echo "===== PERSISTENT DATA VOLUME ====="

docker volume inspect cowork-staging_pgdata >/dev/null

echo "Existing PostgreSQL volume: PASS"

echo "===== COMPOSE VALIDATION ====="

"${COMPOSE[@]}" config --quiet

echo "COMPOSE_CONFIG_PASS"

echo "===== START APPLICATION ====="

"${COMPOSE[@]}" up -d --force-recreate \
    --no-build \
    --pull never \
    --wait \
    --wait-timeout 180

echo "===== CONTAINER STATUS ====="

"${COMPOSE[@]}" ps

echo "STAGING_DEPLOYMENT_SUCCESS"