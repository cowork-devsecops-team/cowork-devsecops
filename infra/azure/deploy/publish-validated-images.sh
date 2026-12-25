#!/usr/bin/env bash
set -euo pipefail
set +x

commit="${1:?Commit SHA required}"
registry="${2:?ACR name required}"

[[ "$commit" =~ ^[a-f0-9]{40}$ ]]
[[ "$registry" =~ ^[a-z0-9]{5,50}$ ]]

server="${registry}.azurecr.io"

: "${GITHUB_OUTPUT:?GITHUB_OUTPUT required}"

export DOCKER_CONFIG
DOCKER_CONFIG="$(mktemp -d)"

chmod 700 "$DOCKER_CONFIG"

cleanup() {
  docker logout "$server" >/dev/null 2>&1 || true
  rm -rf -- "$DOCKER_CONFIG"
}

trap cleanup EXIT

az acr login --name "$registry"

echo "ACR_AUTHENTICATION_PASS"

for service in api postgres nginx; do
  local_image="cowork-${service}:${commit}"
  remote_image="${server}/cowork-${service}:${commit}"

  case "$service" in
    api) expected_user="node" ;;
    postgres) expected_user="70:70" ;;
    nginx) expected_user="101:101" ;;
  esac

  local_id="$(docker image inspect "$local_image" \
    --format '{{.Id}}')"

  [[ "$local_id" =~ ^sha256:[a-f0-9]{64}$ ]]

  test "$(docker image inspect "$local_image" \
    --format '{{.Config.User}}')" = "$expected_user"

  docker tag "$local_image" "$remote_image"

  test "$(docker image inspect "$remote_image" \
    --format '{{.Id}}')" = "$local_id"

  docker push "$remote_image"

  digest="$(az acr repository show \
    --name "$registry" \
    --image "cowork-${service}:${commit}" \
    --query digest -o tsv)"

  [[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]]

  immutable_ref="${server}/cowork-${service}@${digest}"

  docker pull "$immutable_ref"

  test "$(docker image inspect "$immutable_ref" \
    --format '{{.Id}}')" = "$local_id"

  printf '%s_image=%s\n' "$service" "$immutable_ref" \
    >> "$GITHUB_OUTPUT"

  echo "$service : ACR_DIGEST_VERIFICATION_PASS"
done

echo "ALL_VALIDATED_IMAGES_PUBLISHED"
