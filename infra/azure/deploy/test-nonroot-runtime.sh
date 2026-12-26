#!/usr/bin/env bash
set -euo pipefail
set +x

audit_container() {
    local service="$1"
    local expected_uid="$2"
    local container="cowork-staging-${service}-1"

    echo "===== ${service^^} RUNTIME SECURITY ====="

    docker exec "$container" id

    test "$(docker exec "$container" id -u)" = "$expected_uid"

    echo "Non-root UID: PASS"

    docker exec "$container" sh -c \
        'grep -E "^(Uid|Gid|CapEff|NoNewPrivs|Seccomp):" /proc/1/status'

    test "$(docker exec "$container" awk '/^Uid:/{print $2}' /proc/1/status)" = "$expected_uid"

    test "$(docker exec "$container" awk '/^CapEff:/{print $2}' /proc/1/status)" = "0000000000000000"

    test "$(docker exec "$container" awk '/^NoNewPrivs:/{print $2}' /proc/1/status)" = "1"

    test "$(docker exec "$container" awk '/^Seccomp:/{print $2}' /proc/1/status)" = "2"

    docker inspect "$container" \
        --format 'ReadOnly={{.HostConfig.ReadonlyRootfs}} CapDrop={{.HostConfig.CapDrop}} SecurityOpt={{.HostConfig.SecurityOpt}}'

    test "$(docker inspect "$container" --format '{{json .HostConfig.CapDrop}}')" = '["ALL"]'

    if [[ "$service" != "db" ]]; then
        test "$(docker inspect "$container" --format '{{.HostConfig.ReadonlyRootfs}}')" = "true"
    fi

    echo "${service^^}_RUNTIME_SECURITY_PASS"
}

audit_container api 1000
audit_container db 70
audit_container nginx 101

echo "===== TLS PRIVATE KEY PERMISSIONS ====="

docker exec cowork-staging-db-1 \
    stat -c '%u:%g:%a %n' /run/postgresql-tls/server.key

docker exec cowork-staging-nginx-1 \
    stat -c '%u:%g:%a %n' /etc/nginx/certs/server.key

test "$(docker exec cowork-staging-db-1 stat -c '%u:%g:%a' /run/postgresql-tls/server.key)" = "70:70:600"

test "$(docker exec cowork-staging-nginx-1 stat -c '%u:%g:%a' /etc/nginx/certs/server.key)" = "101:101:600"

echo "TLS_KEY_PERMISSIONS_PASS"

echo "===== POSTGRESQL VOLUME ====="

volume=$(docker inspect cowork-staging-db-1 \
    --format '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}')

test "$volume" = "cowork-staging_pgdata"

echo "Volume: $volume"

docker exec cowork-staging-db-1 \
    stat -c '%u:%g:%a %n' /var/lib/postgresql/data

echo "PERSISTENT_VOLUME_PRESERVED"

echo "===== NGINX CONFIGURATION ====="

docker exec cowork-staging-nginx-1 nginx -t

echo "FINAL_NONROOT_RUNTIME_SECURITY_SUCCESS"