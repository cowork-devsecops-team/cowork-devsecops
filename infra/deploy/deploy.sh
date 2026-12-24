#!/usr/bin/env bash
# Deploiement staging, a lancer en root sur l'instance : bash infra/deploy/deploy.sh <tag>
set -euo pipefail

TAG="${1:?usage: deploy.sh <tag de l image>}"
REGION=eu-west-3
cd "$(dirname "$0")/../.."

secret() {
  aws secretsmanager get-secret-value --region "$REGION" \
    --secret-id "cowork/$1" --query SecretString --output text
}

# Une affectation par ligne : un echec arrete le script
POSTGRES_PASSWORD="$(secret postgres-password)"
APP_DB_PASSWORD="$(secret app-db-password)"
QR_SIGNING_KEY="$(secret qr-signing-key)"
METRICS_TOKEN="$(secret metrics-token)"
ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
REGISTRY="$ACCOUNT.dkr.ecr.$REGION.amazonaws.com"
API_IMAGE="$REGISTRY/cowork-api:$TAG"
export POSTGRES_PASSWORD APP_DB_PASSWORD QR_SIGNING_KEY METRICS_TOKEN API_IMAGE

aws ecr get-login-password --region "$REGION" |
  docker login --username AWS --password-stdin "$REGISTRY"

compose=(docker compose -f docker-compose.yml -f docker-compose.staging.yml)
"${compose[@]}" pull
"${compose[@]}" up -d --no-build --wait
"${compose[@]}" ps
