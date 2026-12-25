#!/usr/bin/env bash
set -euo pipefail
set +x

ARTIFACT_DIR="${1:?Artifact directory required}"
COMMIT_SHA="${2:?Commit SHA required}"

if [[ ! "$COMMIT_SHA" =~ ^[a-f0-9]{40}$ ]]; then
    echo "ERROR: Invalid commit SHA" >&2
    exit 1
fi

cd "$ARTIFACT_DIR"

echo "===== ARTIFACT INTEGRITY ====="

for service in api postgres nginx; do
    test -f "${service}.tar.gz"
    test -f "${service}.image-id"
done

test -f SHA256SUMS

sha256sum -c SHA256SUMS

echo "ARTIFACT_CHECKSUMS_PASS"

echo "===== LOAD VALIDATED IMAGES ====="

for service in api postgres nginx; do
    image="cowork-${service}:${COMMIT_SHA}"

    expected_id="$(cat "${service}.image-id")"

    [[ "$expected_id" =~ ^sha256:[a-f0-9]{64}$ ]]

    gzip -dc "${service}.tar.gz" | docker load

    actual_id="$(docker image inspect "$image" \
        --format '{{.Id}}')"

    test "$actual_id" = "$expected_id"

    test "$(docker image inspect "$image" \
        --format '{{.Os}}/{{.Architecture}}')" = "linux/amd64"

    case "$service" in
        api) expected_user="node" ;;
        postgres) expected_user="70:70" ;;
        nginx) expected_user="101:101" ;;
    esac

    test "$(docker image inspect "$image" \
        --format '{{.Config.User}}')" = "$expected_user"

    echo "$service : IMAGE_ID_PASS"
    echo "$service : ARCHITECTURE_PASS"
    echo "$service : NONROOT_PASS"
done

echo "ALL_VALIDATED_IMAGES_LOADED"