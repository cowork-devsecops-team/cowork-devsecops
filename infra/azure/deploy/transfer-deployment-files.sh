#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

commit="${1:?Commit SHA required}"

[[ "$commit" =~ ^[a-f0-9]{40}$ ]]
test "$(git rev-parse HEAD)" = "$commit"

RG="rg-cowork-staging"
VM="vm-cowork-staging"

files=(
  docker-compose.yml
  docker-compose.tls.yml
  docker-compose.postgresql-tls.yml
  docker-compose.azure.yml
  db/init/01-schema.sql
  db/init/02-roles.sh
  db/tls/postgresql.conf
  db/tls/pg_hba.conf
  infra/azure/deploy/nginx.conf
  infra/azure/deploy/start-postgresql-nonroot.sh
  infra/azure/deploy/deploy-staging.sh
  infra/azure/deploy/test-https.sh
  infra/azure/deploy/test-postgresql-tls.sh
  infra/azure/deploy/test-metrics.sh
  infra/azure/deploy/test-security-runtime.sh
  infra/azure/deploy/test-nonroot-runtime.sh
)

work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT

mkdir -p "$work/files"

for file in "${files[@]}"; do
  mkdir -p "$work/files/$(dirname "$file")"

  git show "$commit:$file" > "$work/files/$file"

  test -s "$work/files/$file"
done

(
  cd "$work/files"
  sha256sum "${files[@]}" > SHA256SUMS
  tar -czf "$work/deployment.tar.gz" \
    SHA256SUMS "${files[@]}"
)

archive_hash="$(sha256sum "$work/deployment.tar.gz" |
  awk '{print $1}')"

payload="$(base64 -w0 "$work/deployment.tar.gz")"

remote="$work/remote-transfer.sh"

cat > "$remote" <<'REMOTE'
#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

APP="/opt/cowork/app"

test -d "$APP"
test -d "$APP/infra/nginx/certs"
test -d "$APP/db/tls/certs"

docker volume inspect cowork-staging_pgdata >/dev/null

tmp="$(mktemp -d /opt/cowork/transfer.XXXXXX)"
trap 'rm -rf -- "$tmp"' EXIT

REMOTE

printf "printf '%%s' '%s' | base64 -d > \"\$tmp/deployment.tar.gz\"\n" \
  "$payload" >> "$remote"

printf "echo '%s  deployment.tar.gz' > \"\$tmp/archive.sha256\"\n" \
  "$archive_hash" >> "$remote"

cat >> "$remote" <<'REMOTE'
cd "$tmp"

sha256sum -c archive.sha256

mkdir extracted

tar -xzf deployment.tar.gz \
  --no-same-owner \
  --no-same-permissions \
  -C extracted

cd extracted

sha256sum -c SHA256SUMS

echo "TRANSFER_INTEGRITY_PASS"

REMOTE

for file in "${files[@]}"; do
  case "$file" in
    *.sh) mode=0755 ;;
    docker-compose*.yml) mode=0600 ;;
    *) mode=0644 ;;
  esac

  printf 'install -D -m %s "%s" "$APP/%s"\n' \
    "$mode" "$file" "$file" >> "$remote"
done

cat >> "$remote" <<'REMOTE'

cd "$APP"

sha256sum -c "$tmp/extracted/SHA256SUMS"

test "$(stat -c '%u:%g:%a' \
  infra/nginx/certs/server.key)" = "101:101:600"

test "$(stat -c '%u:%g:%a' \
  db/tls/certs/server.key)" = "70:70:600"

docker volume inspect cowork-staging_pgdata >/dev/null

echo "CERTIFICATES_PRESERVED"
echo "POSTGRESQL_VOLUME_PRESERVED"
REMOTE

printf "echo '%s' > \"\$APP/.deployment-commit\"\n" \
  "$commit" >> "$remote"

echo 'echo "CD_TRANSFER_SUCCESS"' >> "$remote"

result="$(az vm run-command invoke \
  --resource-group "$RG" \
  --name "$VM" \
  --command-id RunShellScript \
  --scripts "@$remote" \
  --query 'value[].message' \
  -o tsv)"

printf '%s\n' "$result"

grep -Fxq 'CD_TRANSFER_SUCCESS' <<< "$result"

echo "DEPLOYMENT_FILES_TRANSFERRED"
