#!/usr/bin/env bash
set -euo pipefail
set +x

CA="/opt/cowork/pki/https/ca.crt"
URL="https://localhost"

echo "===== HTTPS HEALTH CHECK ====="

curl --fail --silent --show-error \
    --cacert "$CA" \
    "$URL/health"

echo
echo "HTTPS_HEALTH_PASS"

echo "===== TLS 1.2 ====="

curl --fail --silent --show-error \
    --cacert "$CA" \
    --tlsv1.2 --tls-max 1.2 \
    "$URL/health" >/dev/null

echo "TLS_1_2_PASS"

echo "===== TLS 1.3 ====="

curl --fail --silent --show-error \
    --cacert "$CA" \
    --tlsv1.3 --tls-max 1.3 \
    "$URL/health" >/dev/null

echo "TLS_1_3_PASS"

echo "===== TLS 1.0 REJECTION ====="

if curl --fail --silent \
    --cacert "$CA" \
    --tlsv1.0 --tls-max 1.0 \
    "$URL/health" >/dev/null 2>&1; then
    echo "ERROR: TLS 1.0 accepted"
    exit 1
fi

echo "TLS_1_0_REJECTED_BY_CLIENT_TEST"

echo "===== HSTS HEADER ====="

curl --fail --silent --show-error \
    --cacert "$CA" \
    -D - -o /dev/null \
    "$URL/health" |
    grep -i '^strict-transport-security:'

echo "===== CONTAINER HEALTH ====="

for service in db api; do
    status="$(docker inspect \
        --format '{{.State.Health.Status}}' \
        "cowork-staging-${service}-1")"

    echo "$service: $status"

    test "$status" = "healthy"
done

echo "===== NGINX STATUS ====="

test "$(docker inspect \
    --format '{{.State.Status}}' \
    cowork-staging-nginx-1)" = "running"

echo "nginx: running"

docker exec cowork-staging-nginx-1 nginx -t

curl --fail --silent --show-error \
    --cacert "$CA" \
    "$URL/health" >/dev/null

echo "NGINX_HTTPS_PASS"

echo "===== PORT ISOLATION ====="

for service in api db; do
    published="$(docker port "cowork-staging-${service}-1")"

    test -z "$published"

    echo "$service: NO_PUBLISHED_PORTS"
done

docker port cowork-staging-nginx-1

echo "===== BACKEND NETWORK ====="

test "$(docker network inspect \
    cowork-staging_backend \
    --format '{{.Internal}}')" = "true"

echo "BACKEND_INTERNAL_NETWORK_PASS"

echo "===== API RUNTIME SECURITY ====="

docker inspect cowork-staging-api-1 \
    --format 'User={{.Config.User}} ReadOnly={{.HostConfig.ReadonlyRootfs}} CapDrop={{json .HostConfig.CapDrop}} SecurityOpt={{json .HostConfig.SecurityOpt}}'

docker exec cowork-staging-api-1 id

echo "HTTPS_AND_NETWORK_VALIDATION_SUCCESS"