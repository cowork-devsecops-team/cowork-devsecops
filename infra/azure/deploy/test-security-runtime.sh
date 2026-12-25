#!/usr/bin/env bash
set -euo pipefail
set +x

echo "===== LEGACY TLS REJECTION ====="

for version in tls1 tls1_1; do
    result="$(openssl s_client \
        -connect 127.0.0.1:443 \
        -servername localhost \
        "-$version" \
        -cipher 'DEFAULT:@SECLEVEL=0' \
        </dev/null 2>&1 || true)"

    if grep -qi 'alert protocol version' <<< "$result"; then
        echo "$version: REJECTED_BY_SERVER"
    else
        echo "$version: INCONCLUSIVE"
        exit 1
    fi
done

echo "===== API EFFECTIVE SECURITY ====="

docker exec cowork-staging-api-1 sh -c '
    set -eu

    grep -E "^(NoNewPrivs|Seccomp|CapEff):" /proc/1/status

    grep -Eq "^NoNewPrivs:[[:space:]]+1$" /proc/1/status
    grep -Eq "^Seccomp:[[:space:]]+2$" /proc/1/status
    grep -Eq "^CapEff:[[:space:]]+0000000000000000$" /proc/1/status

    test "$(id -u)" = "1000"

    if touch /cowork-security-test 2>/dev/null; then
        rm -f /cowork-security-test
        exit 1
    fi

    echo "API_RUNTIME_SECURITY_PASS"
'

echo "===== NETWORK MEMBERSHIP ====="

for service in api db nginx; do
    echo "$service:"
    docker inspect "cowork-staging-${service}-1" \
        --format '{{range $name, $net := .NetworkSettings.Networks}}{{println $name}}{{end}}'
done

test "$(docker inspect cowork-staging-db-1 \
    --format '{{len .NetworkSettings.Networks}}')" = "1"

test "$(docker inspect cowork-staging-nginx-1 \
    --format '{{len .NetworkSettings.Networks}}')" = "1"

test "$(docker inspect cowork-staging-api-1 \
    --format '{{len .NetworkSettings.Networks}}')" = "2"

for network in backend frontend; do
    echo "$network:"
    docker network inspect "cowork-staging_$network" \
        --format '{{range .Containers}}{{println .Name}}{{end}}'
done

backend="$(docker network inspect cowork-staging_backend \
    --format '{{range .Containers}}{{println .Name}}{{end}}' | sed "/^[[:space:]]*$/d" | sort)"

frontend="$(docker network inspect cowork-staging_frontend \
    --format '{{range .Containers}}{{println .Name}}{{end}}' | sed "/^[[:space:]]*$/d" | sort)"

test "$backend" = "$(printf '%s\n' cowork-staging-api-1 cowork-staging-db-1)"
test "$frontend" = "$(printf '%s\n' cowork-staging-api-1 cowork-staging-nginx-1)"

echo "NETWORK_SEGMENTATION_PASS"

echo "===== SSH DISABLED ====="

if ss -H -lnt 'sport = :22' | grep -q .; then
    echo "ERROR: SSH port listening"
    exit 1
fi

echo "SSH_PORT_DISABLED_PASS"

echo "ADDITIONAL_SECURITY_VALIDATION_SUCCESS"