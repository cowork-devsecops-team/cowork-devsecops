#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

commit="${1:?Commit SHA required}"
api="${2:?API image required}"
db="${3:?PostgreSQL image required}"
nginx="${4:?Nginx image required}"

RG="rg-cowork-staging"
VM="vm-cowork-staging"
ACR="acrcoworke44eea00df2c.azurecr.io"

[[ "$commit" =~ ^[a-f0-9]{40}$ ]]

validate_ref() {
  local image="$1"
  local repository="$2"
  local digest="${image##*@}"

  [[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]]

  test "$image" = "$ACR/$repository@$digest"
}

validate_ref "$api" cowork-api
validate_ref "$db" cowork-postgres
validate_ref "$nginx" cowork-nginx

work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT

remote="$work/deploy.sh"

cat > "$remote" <<'REMOTE'
#!/usr/bin/env bash
set -euo pipefail
set +x
umask 077

cd /opt/cowork/app

REMOTE

printf 'test "$(cat .deployment-commit)" = "%s"\n' \
  "$commit" >> "$remote"

printf 'bash infra/azure/deploy/deploy-staging.sh "%s" "%s" "%s"\n' \
  "$api" "$db" "$nginx" >> "$remote"

echo 'echo "CD_AZURE_DEPLOYMENT_SUCCESS"' >> "$remote"

run_remote() {
  local script="$1"
  local marker="$2"
  local result

  result="$(az vm run-command invoke \
    --resource-group "$RG" \
    --name "$VM" \
    --command-id RunShellScript \
    --scripts "$script" \
    --query 'value[].message' \
    -o tsv)"

  printf '%s\n' "$result"

  grep -Fxq "$marker" <<< "$result"
}

run_remote "@$remote" "CD_AZURE_DEPLOYMENT_SUCCESS"

echo "AZURE_DEPLOYMENT_PASS"

run_remote \
  "bash /opt/cowork/app/infra/azure/deploy/test-https.sh" \
  "HTTPS_AND_NETWORK_VALIDATION_SUCCESS"

run_remote \
  "bash /opt/cowork/app/infra/azure/deploy/test-postgresql-tls.sh" \
  "POSTGRESQL_TLS_VALIDATION_SUCCESS"

run_remote \
  "bash /opt/cowork/app/infra/azure/deploy/test-metrics.sh" \
  "METRICS_SECURITY_VALIDATION_SUCCESS"

run_remote \
  "bash /opt/cowork/app/infra/azure/deploy/test-security-runtime.sh" \
  "ADDITIONAL_SECURITY_VALIDATION_SUCCESS"

run_remote \
  "bash /opt/cowork/app/infra/azure/deploy/test-nonroot-runtime.sh" \
  "FINAL_NONROOT_RUNTIME_SECURITY_SUCCESS"

echo "ALL_AZURE_POST_DEPLOYMENT_TESTS_PASSED"
