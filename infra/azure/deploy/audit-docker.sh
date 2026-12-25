#!/usr/bin/env bash
set -euo pipefail

echo "=== SECURITE DOCKER ==="
docker info --format '{{json .SecurityOptions}}'

echo "=== DRIVER DE JOURNALISATION ==="
docker info --format '{{.LoggingDriver}}'

echo "=== CONFIGURATION DU DAEMON ==="
if [ -f /etc/docker/daemon.json ]; then
    cat /etc/docker/daemon.json
else
    echo "Aucune configuration personnalisee"
fi

echo "=== SOCKET DOCKER ==="
stat -c '%A %U %G %n' /var/run/docker.sock

echo "=== GROUPE DOCKER ==="
getent group docker

echo "=== PORTS EN ECOUTE ==="
ss -lntp

echo "=== CONTENEURS ==="
docker ps -a

echo "=== AUDIT DOCKER : SUCCESS ==="