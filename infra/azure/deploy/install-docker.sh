#!/usr/bin/env bash
set -euo pipefail

export DEBIAN_FRONTEND=noninteractive

echo "=== INSTALLATION DES PREREQUIS ==="
apt-get update -qq
apt-get install -y -qq ca-certificates curl

echo "=== DEPOT OFFICIEL DOCKER ==="
install -m 0755 -d /etc/apt/keyrings

curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  -o /etc/apt/keyrings/docker.asc

chmod a+r /etc/apt/keyrings/docker.asc

. /etc/os-release

cat > /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: ${VERSION_CODENAME}
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

echo "=== INSTALLATION DOCKER ==="
apt-get update -qq

apt-get install -y -qq \
  docker-ce \
  docker-ce-cli \
  containerd.io \
  docker-buildx-plugin \
  docker-compose-plugin

echo "=== ACTIVATION DU SERVICE ==="
systemctl enable --now docker

echo "=== VERIFICATION ==="
docker --version
docker compose version
systemctl is-active docker
systemctl is-enabled docker

echo "=== INSTALLATION DOCKER : SUCCESS ==="