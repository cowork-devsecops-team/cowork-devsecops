#!/usr/bin/env bash
# Prepare un scan ZAP AUTHENTIFIE : cree un compte de test jetable, se connecte,
# puis ecrit la session dans un fichier de configuration lu par ZAP.
# Usage : bash dast/connexion-zap.sh http://localhost:3000 zap/auth.prop
set -euo pipefail

API="${1:-http://localhost:3000}"
SORTIE="${2:-zap/auth.prop}"
COOKIES="$(mktemp)"
trap 'rm -f "$COOKIES"' EXIT

EMAIL="zap-$(openssl rand -hex 6)@cowork.test"
MDP="Zap-$(openssl rand -hex 16)-1a"
masquer() { if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::add-mask::$1"; fi; }
masquer "$MDP"

valeur() { awk -v n="$1" '$6 == n { v = $7 } END { print v }' "$COOKIES"; }
envoyer() { # route
  curl -sS -o /dev/null -w '%{http_code}' -b "$COOKIES" -c "$COOKIES" \
    -H 'Content-Type: application/json' -H "X-CSRF-Token: $(valeur cowork_csrf)" \
    -d "{\"email\":\"$EMAIL\",\"password\":\"$MDP\"}" "$API$1"
}

curl -sSf -o /dev/null -c "$COOKIES" "$API/auth/csrf"
[ "$(envoyer /auth/register)" = 201 ] || { echo "Inscription refusee"; exit 1; }
[ "$(envoyer /auth/login)" = 200 ] || { echo "Connexion refusee"; exit 1; }

CSRF="$(valeur cowork_csrf)"
# Tous les cookies obtenus (session + CSRF), sans dependre du nom du cookie de session.
COOKIE="$(awk '($0 !~ /^#/ || /^#HttpOnly_/) && NF >= 7 { printf "%s%s=%s", s, $6, $7; s = "; " }' "$COOKIES")"
masquer "$CSRF"
masquer "$COOKIE"

# Preuve que la session marche avant de lancer ZAP.
CODE="$(curl -sS -o /dev/null -w '%{http_code}' -H "Cookie: $COOKIE" "$API/auth/me")"
[ "$CODE" = 200 ] || { echo "Session refusee par /auth/me : $CODE"; exit 1; }

regle() { # numero en-tete valeur
  printf '%s\n' "replacer.full_list($1).description=session-$1" \
    "replacer.full_list($1).enabled=true" \
    "replacer.full_list($1).matchtype=REQ_HEADER" \
    "replacer.full_list($1).matchstr=$2" \
    "replacer.full_list($1).regex=false" \
    "replacer.full_list($1).replacement=$3"
}
mkdir -p "$(dirname "$SORTIE")"
{ regle 0 Cookie "$COOKIE"; regle 1 X-CSRF-Token "$CSRF"; } > "$SORTIE"
echo "Session ZAP prete : /auth/me repond 200"
