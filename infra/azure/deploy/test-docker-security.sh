#!/usr/bin/env bash
set -euo pipefail

NAME="cowork-security-test"

trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT

echo "=== TELECHARGEMENT IMAGE DE TEST ==="
docker pull alpine:3.22

echo "=== CREATION CONTENEUR DE TEST ==="
docker run -d \
  --name "$NAME" \
  --read-only \
  --cap-drop ALL \
  --tmpfs /tmp \
  alpine:3.22 sleep 300

echo "=== NO NEW PRIVILEGES ==="
docker exec "$NAME" grep NoNewPrivs /proc/1/status

echo "=== SECCOMP ==="
docker exec "$NAME" grep Seccomp: /proc/1/status

echo "=== CAPABILITIES ==="
docker exec "$NAME" grep CapEff /proc/1/status

echo "=== APPARMOR ==="
docker exec "$NAME" cat /proc/1/attr/current

echo "=== READ ONLY ==="
docker inspect --format '{{.HostConfig.ReadonlyRootfs}}' "$NAME"

echo "=== ROTATION DES LOGS ==="
docker inspect --format '{{json .HostConfig.LogConfig}}' "$NAME"

echo "=== TEST ECRITURE INTERDITE ==="
if docker exec "$NAME" touch /security-test 2>/dev/null; then
    echo "Read-only test : FAIL"
    exit 1
else
    echo "Read-only test : PASS"
fi

echo "=== VERIFICATION NO NEW PRIVILEGES ==="
docker exec "$NAME" grep -Eq '^NoNewPrivs:[[:space:]]+1$' /proc/1/status

echo "=== NETTOYAGE ==="
docker rm -f "$NAME"

echo "=== TEST SECURITE DOCKER : SUCCESS ==="