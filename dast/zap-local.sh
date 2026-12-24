#!/usr/bin/env bash
# Scan ZAP sur ton PC (Docker Desktop, Git Bash). Mode d'emploi : dast/README.md
# Avant : lancer l'API avec  RATE_LIMIT_MAX=100000 QR_SIGNING_KEY=$(openssl rand -hex 32) npm run dev
set -uo pipefail
cd "$(dirname "$0")/.."

mkdir -p zap-local
# Dans Docker, "localhost" designe le conteneur : on vise le PC avec host.docker.internal.
sed 's#http://localhost:3000#http://host.docker.internal:3000#' openapi.yaml > zap-local/openapi.yaml
cp dast/rules.tsv zap-local/

DOSSIER="$(pwd -W 2>/dev/null || pwd)/zap-local"
MSYS_NO_PATHCONV=1 docker run --rm -v "$DOSSIER:/zap/wrk:rw" \
  ghcr.io/zaproxy/zaproxy:2.17.0 zap-api-scan.py \
  -t /zap/wrk/openapi.yaml -f openapi \
  -c rules.tsv -I \
  -r zap-report.html -J zap-report.json -w zap-report.md
CODE=$?

echo
echo "Code de sortie de ZAP : $CODE  (0 = rien a signaler, 1 = au moins une regle FAIL, 2 = avertissements seulement, 3 = erreur)"
echo "Rapport a ouvrir : zap-local/zap-report.html"
