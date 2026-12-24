# Validation du staging HTTPS/TLS - Role C

## 1. Objectif

Mettre en place un environnement de staging local securise
respectant les exigences de chiffrement des communications :

- HTTPS avec TLS 1.2 minimum.
- Redirection automatique HTTP vers HTTPS.
- Activation de HSTS.
- Isolation reseau de l'API et de PostgreSQL.
- Verification independante avec OpenSSL et testssl.sh.

Date de validation : 24 decembre 2026.

## 2. Architecture

Client -> Nginx HTTPS:8443 -> API:3000 -> PostgreSQL:5432

Nginx assure la terminaison TLS et agit comme reverse proxy.

Seuls les ports 8080 et 8443 sont publies sur 127.0.0.1.
L'API et PostgreSQL restent accessibles sur le reseau Docker
sans publication directe de leurs ports.

## 3. Configuration de securite

- Nginx 1.30.9.
- Image Nginx verrouillee par digest SHA-256.
- TLS 1.2 et TLS 1.3 uniquement.
- Suites cryptographiques AES-GCM pour TLS 1.2.
- Desactivation des tickets de session TLS.
- HSTS : max-age=31536000.
- Masquage de la version Nginx sur HTTP et HTTPS.
- Systeme de fichiers Nginx en lecture seule.
- Volumes de configuration et certificats en lecture seule.
- Option no-new-privileges activee.
- Certificats et cles exclus de Git et du contexte Docker.

## 4. Certificat TLS

- Certificat autosigne reserve aux tests locaux.
- Algorithme RSA 2048 bits.
- Signature SHA256 avec RSA.
- CN : localhost.
- SAN : localhost et 127.0.0.1.
- Validite : du 24/12/2026 au 24/12/2027.

La cle privee n'est pas versionnee dans Git.

La verification HTTPS a ete effectuee avec curl --cacert,
sans desactiver la verification du certificat.

## 5. Validation fonctionnelle

| Controle | Resultat |
|---|---|
| Docker Compose up | PASS - exit 0 |
| PostgreSQL | Healthy |
| API CoWork | Healthy |
| Nginx | Running |
| nginx -t | PASS - exit 0 |
| Redirection HTTP | 308 Permanent Redirect |
| HTTPS /health | 200 OK |
| Health check | status: ok |
| Verification du certificat | PASS |
| HSTS | 31536000 secondes |
| Masquage version Nginx | PASS |

## 6. Isolation reseau

| Port | Accessible depuis 127.0.0.1 |
|---|---|
| 3000 - API | Non |
| 5433 - PostgreSQL | Non |
| 8080 - Nginx HTTP | Oui |
| 8443 - Nginx HTTPS | Oui |

Les quatre tests correspondent aux resultats attendus.

## 7. Validation OpenSSL

| Protocole | Resultat | Exit code |
|---|---|---|
| TLS 1.0 | Refuse par le serveur | 1 |
| TLS 1.1 | Refuse par le serveur | 1 |
| TLS 1.2 | Accepte | 0 |
| TLS 1.3 | Accepte | 0 |

TLS 1.2 :

- ECDHE-RSA-AES256-GCM-SHA384.
- Echange de cles X25519.
- Verification du certificat : OK.

TLS 1.3 :

- TLS_AES_256_GCM_SHA384.
- Groupe hybride X25519MLKEM768.
- Verification du certificat : OK.

Le serveur refuse les protocoles obsoletes avec
une alerte TLS protocol version.

## 8. Audit independant testssl.sh

Outil : testssl.sh 3.2.5.

Cible : https://localhost:8443/health.

Code de sortie du scan final : 0.

Resultats :

- SSL 2.0 et SSL 3.0 desactives.
- TLS 1.0 et TLS 1.1 desactives.
- TLS 1.2 et TLS 1.3 actives.
- HTTP 200 OK.
- HSTS actif pendant 365 jours.
- Aucune vulnerabilite detectee parmi les tests realises.

Les controles Heartbleed, CCS, Ticketbleed, CRIME,
POODLE, SWEET32, FREAK, DROWN, LOGJAM, BEAST,
LUCKY13, Winshock et RC4 ne signalent pas
de vulnerabilite sur le service teste.

ROBOT : aucune suite utilisant le transport de cles RSA.

BREACH : aucune compression HTTP detectee sur /health.
Ce resultat ne couvre pas toutes les routes applicatives.

## 9. Analyse des alertes et limites

Le certificat autosigne ne dispose pas d'une chaine
de confiance reconnue par une autorite publique.

Les mecanismes CRL et OCSP sont absents.
Ces limites sont attendues dans cet environnement local.

Pour un staging public, un certificat valide emis par
une autorite de certification reconnue sera necessaire.

Le chiffrement valide concerne uniquement le segment
client-Nginx. Les communications Nginx-API et
API-PostgreSQL ne sont pas encore chiffrees.

L'absence de vulnerabilites detectees ne constitue
pas une garantie absolue de securite.

Aucun deploiement AWS reel n'a ete effectue,
faute de compte et d'identifiants AWS disponibles.

## 10. Correspondance OWASP

Cette configuration contribue principalement a :

- A02 - Cryptographic Failures.
- A05 - Security Misconfiguration.

## 11. Preuves

- tls-https-hsts.jpg
- tls-isolation-reseau.jpg
- tls-versions-protocoles.jpg
- tls-testssl-rapport.txt

## 12. Conclusion

Les exigences HTTPS, TLS 1.2 minimum, redirection HTTP,
HSTS et isolation reseau sont validees en staging local.

Le deploiement HTTPS public et le chiffrement PostgreSQL
restent des validations distinctes.

## 13. Reproduction du certificat local

Depuis la racine du depot, dans PowerShell :

```powershell
New-Item -ItemType Directory -Force infra/nginx/certs

$certDir = (Resolve-Path "infra/nginx/certs").Path

docker run --rm `
    --mount "type=bind,source=$certDir,target=/certs" `
    alpine:latest sh -c "apk add --no-cache openssl && umask 077 && openssl req -x509 -nodes -newkey rsa:2048 -sha256 -days 365 -keyout /certs/server.key -out /certs/server.crt -subj /CN=localhost/O=CoWork/C=MA -addext subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Ne jamais publier la cle privee.

Configurer les variables POSTGRES_PASSWORD, APP_DB_PASSWORD,
QR_SIGNING_KEY et METRICS_TOKEN avec des secrets de test.

Definir API_IMAGE avec une image CoWork construite localement
et STAGING_CORS_ORIGINS avec https://localhost:8443.

Demarrer ensuite le staging :

```powershell
docker compose -p cowork-tls-validation -f docker-compose.yml -f docker-compose.staging.yml -f docker-compose.tls.yml up -d --no-build --wait
```

Verifier HTTPS :

```powershell
curl.exe --cacert infra/nginx/certs/server.crt -i https://localhost:8443/health
```

## Compatibilite avec le Role B - Reverse proxy

La configuration Docker Compose definit TRUST_PROXY=1
pour le backend place derriere un unique reverse proxy Nginx.

Mesures de securite :

- Le port de l'API n'est pas publie directement.
- Nginx remplace X-Forwarded-For par remote_addr.
- Nginx transmet X-Forwarded-Proto=https.
- Le backend du Role B configure Express via config.trustProxy.
- Cette configuration permet la prise en compte de l'adresse
  IP du client pour le rate limiting.

La validation Docker Compose a retourne un code de sortie 0.

Les tests HTTPS, HSTS et testssl.sh precedents restent valides.
Le comportement du rate limiting derriere Nginx devra etre
valide apres integration du backend du Role B.
