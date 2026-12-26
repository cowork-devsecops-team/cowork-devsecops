#!/usr/bin/env bash
set -euo pipefail

export DEBIAN_FRONTEND=noninteractive

echo "=== INSTALLATION DES PREREQUIS ==="

apt-get update -qq
apt-get install -y -qq ca-certificates curl gnupg

echo "=== CONFIGURATION DEPOT MICROSOFT ==="

install -m 0755 -d /etc/apt/keyrings

curl -fsSL https://packages.microsoft.com/keys/microsoft.asc |
    gpg --dearmor --yes -o /etc/apt/keyrings/microsoft.gpg

chmod 0644 /etc/apt/keyrings/microsoft.gpg

. /etc/os-release

cat > /etc/apt/sources.list.d/azure-cli.sources <<EOF
Types: deb
URIs: https://packages.microsoft.com/repos/azure-cli/
Suites: ${VERSION_CODENAME}
Components: main
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/microsoft.gpg
EOF

echo "=== INSTALLATION AZURE CLI ==="

apt-get update -qq
apt-get install -y -qq azure-cli

echo "=== VERIFICATION VERSION ==="

az version --output table

echo "=== INSTALLATION AZURE CLI : SUCCESS ==="