#!/usr/bin/env bash
set -euo pipefail

echo "=== CONFIGURATION SECURISEE DOCKER ==="

install -d -m 0755 /etc/docker

if [ -f /etc/docker/daemon.json ]; then
    cp -a /etc/docker/daemon.json \
        "/etc/docker/daemon.json.bak.$(date +%Y%m%d%H%M%S)"
fi

cat > /etc/docker/daemon.json <<'EOF'
{
  "no-new-privileges": true,
  "icc": false,
  "live-restore": true,
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
EOF

chmod 0644 /etc/docker/daemon.json

echo "=== VALIDATION CONFIGURATION ==="
dockerd --validate --config-file=/etc/docker/daemon.json

echo "=== REDEMARRAGE DOCKER ==="
systemctl restart docker

echo "=== VERIFICATION SERVICE ==="
systemctl is-active docker
systemctl is-enabled docker

echo "=== CONFIGURATION APPLIQUEE ==="
cat /etc/docker/daemon.json

echo "=== OPTIONS DE SECURITE ==="
docker info --format '{{json .SecurityOptions}}'

echo "=== LIVE RESTORE ==="
docker info --format '{{.LiveRestoreEnabled}}'

echo "=== HARDENING DOCKER : SUCCESS ==="