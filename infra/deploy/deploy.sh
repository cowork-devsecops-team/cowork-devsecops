#!/usr/bin/env bash
# Deploiement staging : bash infra/deploy/deploy.sh <commit SHA>
set -euo pipefail

TAG="${1:?usage: deploy.sh <commit SHA>}"
REGION=eu-west-3

if ! [[ "$TAG" =~ ^[0-9a-f]{40}$ ]]; then
  echo "ERREUR : le tag doit etre un SHA Git de 40 caracteres."
  exit 1
fi

: "${STAGING_CORS_ORIGINS:?STAGING_CORS_ORIGINS obligatoire}"

cd "$(dirname "$0")/../.."

secret() {
  aws secretsmanager get-secret-value --region "$REGION" \
    --secret-id "cowork/$1" --query SecretString --output text
}

POSTGRES_PASSWORD="$(secret postgres-password)"
APP_DB_PASSWORD="$(secret app-db-password)"
QR_SIGNING_KEY="$(secret qr-signing-key)"
METRICS_TOKEN="$(secret metrics-token)"

: "${POSTGRES_PASSWORD:?Secret PostgreSQL vide}"
: "${APP_DB_PASSWORD:?Secret applicatif vide}"
: "${QR_SIGNING_KEY:?Secret QR vide}"
: "${METRICS_TOKEN:?Secret metriques vide}"

ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
REGISTRY="$ACCOUNT.dkr.ecr.$REGION.amazonaws.com"
API_IMAGE="$REGISTRY/cowork-api:$TAG"

export POSTGRES_PASSWORD APP_DB_PASSWORD
export QR_SIGNING_KEY METRICS_TOKEN API_IMAGE
export STAGING_CORS_ORIGINS

trap 'docker logout "$REGISTRY" >/dev/null 2>&1 || true' EXIT

aws ecr get-login-password --region "$REGION" |
  docker login --username AWS --password-stdin "$REGISTRY"

compose=(docker compose -f docker-compose.yml -f docker-compose.staging.yml)

"${compose[@]}" config --quiet
"${compose[@]}" pull
"${compose[@]}" up -d --no-build --wait --wait-timeout 120
"${compose[@]}" ps

curl --fail --silent --show-error \
  --retry 5 --retry-delay 3 --max-time 10 \
  http://127.0.0.1:3000/health

echo
echo "Deploiement termine : health check reussi."
