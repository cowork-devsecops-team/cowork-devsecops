#!/usr/bin/env bash
set -euo pipefail
set +x

CA="/opt/cowork/pki/https/ca.crt"
URL="https://localhost/metrics"

echo "===== METRICS WITHOUT TOKEN ====="

status="$(curl --silent --show-error \
    --cacert "$CA" \
    -o /dev/null \
    -w '%{http_code}' \
    "$URL")"

echo "HTTP status: $status"

test "$status" = "401"

echo "METRICS_NO_TOKEN_PASS"

echo "===== METRICS INVALID TOKEN ====="

INVALID_TOKEN="invalid-$(openssl rand -hex 32)"

status="$(curl --silent --show-error \
    --cacert "$CA" \
    -H "Authorization: Bearer $INVALID_TOKEN" \
    -o /dev/null \
    -w '%{http_code}' \
    "$URL")"

echo "HTTP status: $status"

test "$status" = "401"

echo "METRICS_INVALID_TOKEN_PASS"

echo "===== METRICS VALID TOKEN ====="

TOKEN="$(docker exec cowork-staging-api-1 \
    node -e 'process.stdout.write(process.env.METRICS_TOKEN || "")')"

trap 'unset TOKEN' EXIT

test "${#TOKEN}" -ge 32

status="$(printf 'header = "Authorization: Bearer %s"\n' "$TOKEN" |
    curl --config - \
        --silent --show-error \
        --cacert "$CA" \
        -o /dev/null \
        -w '%{http_code}' \
        "$URL")"

unset TOKEN

echo "HTTP status: $status"

test "$status" = "200"

echo "METRICS_VALID_TOKEN_PASS"

echo "METRICS_SECURITY_VALIDATION_SUCCESS"