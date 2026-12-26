#!/usr/bin/env bash
set -euo pipefail

echo "=== DESACTIVATION SSH ==="

systemctl disable --now ssh.socket
systemctl disable --now ssh.service

echo "=== VERIFICATION SSH ==="

if systemctl is-active --quiet ssh.socket ||
   systemctl is-active --quiet ssh.service; then
    echo "Service SSH : FAIL"
    exit 1
fi

echo "Service SSH : INACTIVE"

echo "=== VERIFICATION PORT 22 ==="

if ss -H -lnt 'sport = :22' | grep -q .; then
    echo "Port 22 : FAIL"
    exit 1
fi

echo "Port 22 : NOT LISTENING"

echo "=== VERIFICATION DOCKER ==="
systemctl is-active docker

echo "=== VERIFICATION AGENT AZURE ==="
systemctl is-active walinuxagent

echo "=== HARDENING UBUNTU : SUCCESS ==="