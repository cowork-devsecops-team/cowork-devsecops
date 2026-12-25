#!/usr/bin/env bash
# Verifies that a backup produced by backup-staging.sh can be fully restored.
#
# The dump is restored into a disposable PostgreSQL container that has no
# network, keeps its data in memory (tmpfs) and is removed on exit. The live
# staging database and its volume are never written: they are not mounted and
# no command is sent to the live container.
#
# Usage: verify-restore.sh <backup-directory>
set -euo pipefail
set +x
umask 077

backup="${1:?Backup directory required}"
project="${COWORK_COMPOSE_PROJECT:-cowork-staging}"

test -d "$backup"
cd "$backup"

echo "===== BACKUP INTEGRITY ====="

for f in cowork.dump SHA256SUMS row-counts.txt; do
    test -s "$f"
done

sha256sum -c SHA256SUMS

echo "Backup checksums: PASS"

# Same image as the live database, so the restore uses the same PostgreSQL build.
db_container=$(docker ps -q \
    --filter "label=com.docker.compose.project=$project" \
    --filter "label=com.docker.compose.service=db")

test -n "$db_container"

image=$(docker inspect "$db_container" --format '{{.Config.Image}}')
test -n "$image"

name="cowork-restore-verify-$$"
password="$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')"

cleanup() {
    docker rm -f -v "$name" >/dev/null 2>&1 || true
}

trap cleanup EXIT

echo "===== DISPOSABLE RESTORE CONTAINER ====="

docker run -d --name "$name" \
    --network none \
    --user 70:70 \
    --cap-drop ALL \
    --security-opt no-new-privileges:true \
    --tmpfs /var/lib/postgresql/data:uid=70,gid=70,mode=0700 \
    --tmpfs /var/run/postgresql:uid=70,gid=70,mode=0775 \
    --tmpfs /tmp:mode=1777 \
    --env POSTGRES_USER=cowork_admin \
    --env POSTGRES_DB=cowork \
    --env POSTGRES_PASSWORD="$password" \
    --entrypoint docker-entrypoint.sh \
    "$image" postgres >/dev/null

unset password

# The disposable container must not share any volume with the live database.
test -z "$(docker inspect "$name" --format '{{range .Mounts}}{{.Type}}:{{.Name}} {{end}}')"

echo "No volume or bind mount: PASS"

ready=0
for _ in $(seq 1 60); do
    if docker exec "$name" pg_isready -U cowork_admin -d cowork -q 2>/dev/null &&
        docker exec "$name" psql -U cowork_admin -d cowork -tAc 'SELECT 1' >/dev/null 2>&1; then
        ready=1
        break
    fi
    sleep 1
done

test "$ready" = "1"

echo "Disposable PostgreSQL: READY"

echo "===== RESTORE ====="

# Roles are cluster objects and are not part of pg_dump: recreate the
# application role without login so the restored GRANT/REVOKE apply.
docker exec "$name" psql -v ON_ERROR_STOP=1 -U cowork_admin -d cowork -qc \
    'CREATE ROLE cowork_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE'

docker exec -i "$name" pg_restore -U cowork_admin -d cowork \
    --exit-on-error --single-transaction < cowork.dump

echo "pg_restore: PASS"

echo "===== DATA COMPARISON ====="

restored="$(docker exec "$name" psql -U cowork_admin -d cowork -tA -F ' ' -c "
    SELECT t.relname, (xpath('/row/c/text()',
        query_to_xml(format('SELECT count(*) AS c FROM public.%I', t.relname),
        false, true, '')))[1]::text
    FROM pg_class t JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public' AND t.relkind = 'r'
    ORDER BY t.relname")"

diff <(sort row-counts.txt) <(printf '%s\n' "$restored" | sort)

echo "Row counts identical to backup: PASS"

echo "===== SECURITY CONTROLS AFTER RESTORE ====="

check() {
    local label="$1" sql="$2" expected="$3" actual
    actual="$(docker exec "$name" psql -U cowork_admin -d cowork -tAc "$sql")"
    test "$actual" = "$expected"
    echo "$label: PASS"
}

check "Constraint no_double_booking" \
    "SELECT count(*) FROM pg_constraint WHERE conname = 'no_double_booking'" 1
check "Constraint qr_scans_jti_unique" \
    "SELECT count(*) FROM pg_constraint WHERE conname = 'qr_scans_jti_unique'" 1
check "cowork_app INSERT on qr_scans" \
    "SELECT has_table_privilege('cowork_app', 'public.qr_scans', 'INSERT')" t
check "cowork_app UPDATE on qr_scans refused" \
    "SELECT has_table_privilege('cowork_app', 'public.qr_scans', 'UPDATE')" f
check "cowork_app DELETE on qr_scans refused" \
    "SELECT has_table_privilege('cowork_app', 'public.qr_scans', 'DELETE')" f
check "cowork_app not superuser" \
    "SELECT rolsuper FROM pg_roles WHERE rolname = 'cowork_app'" f

echo "RESTORE_VERIFICATION_SUCCESS"
