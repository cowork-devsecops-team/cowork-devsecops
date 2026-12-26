# Validation de l'integration Role B / Role C

## 1. Objectif

Valider la compatibilite du backend du Role B avec
l'infrastructure securisee du Role C, dans un environnement
Docker Compose local en mode production.

Date : 24 decembre 2026.

## 2. Versions testees

- Branche locale : test/integration-role-b-c
- Commit final teste : 8f995cf
- Backend Role B : 74ca513
- Nginx HTTPS (PR #56) : 0d3237f
- PostgreSQL TLS (PR #57) : 62a28d8
- Image API : cowork-api:integration-b-c
- Node.js : 22.24.0
- PostgreSQL : 16.16
- Docker Compose : 5.6.0

La branche locale combine les contributions B et C.
Elle ne constitue pas une fusion officielle dans main.

## 3. Architecture validee

Client -> HTTPS Nginx -> HTTP interne API Express
API Express -> PostgreSQL TLS 1.3

Services Docker :

- nginx : ports 8080 et 8443 sur 127.0.0.1
- api : port interne 3000, non publie
- db : port interne 5432, non publie

L'API utilise TRUST_PROXY=1.
Nginx remplace X-Forwarded-For par remote_addr.

## 4. Construction et demarrage

- Construction Docker : PASS
- Compilation TypeScript : PASS
- Validation Docker Compose : exit code 0
- Initialisation PostgreSQL : PASS
- Creation du schema officiel : PASS
- Creation du role cowork_app : PASS
- API en mode production : PASS
- Trois services healthy : PASS
- Demarrage final : exit code 0

Preuves :

- integration-b-c-build.jpg
- integration-b-c-staging-healthy.jpg

## 5. Incident CA et correction

### Cause

Le certificat public CA PostgreSQL etait monte avec
les permissions 0600 et appartenait a root.

L'API fonctionne avec l'utilisateur node, UID 1000.

La validation Zod refusait le demarrage :

DATABASE_SSL_CA_FILE : fichier introuvable,
illisible ou sans certificat PEM.

Diagnostic : CA_NOT_READABLE.

### Correction

Appliquer chmod 644 uniquement au certificat public ca.crt.

Permissions finales :

- ca.crt : 0644
- ca.key : 0600
- server.key : 0600

Resultats :

- CA_READABLE
- CA permission test exit code : 0
- Staging startup exit code : 0

La verification TLS reste active.
L'API reste non-root.
Aucune cle privee n'est rendue publique.

Preuve : integration-b-c-ca-apres.jpg

La capture initiale de l'erreur n'est pas disponible
dans les fichiers verifies. Le diagnostic est issu
des logs du test.

## 6. HTTPS et isolation reseau

| Controle | Resultat |
|---|---|
| Redirection HTTP vers HTTPS | 308 |
| HTTPS avec certificat verifie | 200 |
| Health endpoint | status ok |
| HSTS | max-age=31536000 |
| CSP | Presente |
| X-Content-Type-Options | nosniff |
| Port 3000 accessible depuis Windows | Non |
| Port 5432 accessible depuis Windows | Non |
| Port 5433 accessible depuis Windows | Non |
| Port 8080 accessible depuis Windows | Oui |
| Port 8443 accessible depuis Windows | Oui |

Le test HTTPS utilise --cacert, sans option -k.

Preuves :

- integration-b-c-https.jpg
- integration-b-c-isolation.jpg

## 7. PostgreSQL TLS depuis Node.js

Le test utilise la fonction createPool du backend.

| Parametre | Resultat |
|---|---|
| DATABASE_SSL | true |
| CA configuree | true |
| Utilisateur | cowork_app |
| Base | cowork |
| Connexion chiffree | true |
| Protocole negocie | TLSv1.3 |
| Cipher | TLS_AES_256_GCM_SHA384 |
| Bits | 256 |

NODE_POSTGRESQL_TLS: PASS

Code de sortie : 0.

Preuve : integration-b-c-node-postgresql-tls.jpg

## 8. Tests negatifs TLS

Connexion sans chiffrement :

- SQLSTATE : 28000
- Cause : pg_hba.conf rejects connection, no encryption
- WITHOUT_TLS: PASS

Connexion sans CA approuvee :

- UNABLE_TO_VERIFY_LEAF_SIGNATURE
- UNTRUSTED_CA: PASS

Code de sortie : 0.

Preuve : integration-b-c-tls-rejets.jpg

## 9. Moindre privilege PostgreSQL

Le role cowork_app ne possede aucun des privileges suivants :

- SUPERUSER
- CREATEDB
- CREATEROLE
- REPLICATION
- BYPASSRLS

Permissions sur qr_scans :

| Operation | Autorisee |
|---|---|
| SELECT | Oui |
| INSERT | Oui |
| UPDATE | Non |
| DELETE | Non |

LEAST_PRIVILEGE: PASS

Code de sortie : 0.

Preuve : integration-b-c-moindre-privilege.jpg

## 10. Rate limiting derriere Nginx

Configuration : 100 requetes par 60 secondes.

Test local de 110 requetes HTTPS :

- HTTP 200 : 100
- HTTP 429 : 10

RATE_LIMITING: PASS

Le seuil configure est respecte.

La capture dediee n'est pas disponible dans les
fichiers verifies. Les resultats proviennent
de la sortie PowerShell du test.

## 11. Anti-rejeu QR avec PostgreSQL TLS

Le test utilise le repository PgScanStore du Role B,
le schema officiel PostgreSQL et createPool.

L'insertion atomique repose sur :

INSERT INTO qr_scans (jti, booking_id)
VALUES ($1, $2)
ON CONFLICT (jti) DO NOTHING
RETURNING id;

| Test | Resultat |
|---|---|
| Premier scan | PASS |
| Rejeu sequentiel | PASS |
| Anti-rejeu concurrent | PASS |
| Persistance unique du JTI | PASS |
| Reservation inexistante | PASS |
| UPDATE interdit | PASS |
| DELETE interdit | PASS |
| Connexion TLS | PASS |

Test concurrent :

- 10 tentatives avec le meme JTI
- 1 insertion acceptee
- 9 tentatives rejetees
- 1 seule ligne persistante

Les tentatives UPDATE et DELETE sont refusees
avec SQLSTATE 42501.

QR_INTEGRATION: PASS

Code de sortie : 0.

Preuve : integration-b-c-qr-anti-replay.jpg

## 12. Protection des secrets

- Secrets temporaires generes aleatoirement.
- Aucune valeur de secret affichee volontairement.
- Certificats locaux exclus de Git.
- Cles privees exclues du contexte Docker.
- API executee sans privileges root.
- Aucun certificat suivi par Git lors de la verification.

## 13. Limites

- Validation effectuee localement avec Docker Compose.
- Aucun deploiement AWS realise.
- Certificats locaux, sans autorite publique.
- Communication Nginx vers API en HTTP interne.
- TLS 1.3 negocie par le backend ; TLS 1.2 autorise
  mais non negocie lors de ce test Node.js.
- Verification du nom d'hote PostgreSQL testee
  precedemment avec psql, pas avec Node.js ici.
- Anti-rejeu valide au niveau du repository PostgreSQL.
- Parcours HTTP QR complet avec authentification
  et signature non couvert par ce test.
- Persistance complete des autres repositories
  applicatifs non validee.
- Resistance du rate limiting a la falsification
  des en-tetes proxy non testee dynamiquement.
- Suite globale des tests applicatifs non executee ici.
- Execution effective du CD non couverte.
- Fusion officielle des PR soumise aux revues GitHub.

## 14. Conclusion

Les controles techniques testes pour l'integration
locale des Roles B et C sont valides.

Le backend utilise PostgreSQL avec une connexion
TLS 1.3 et un role applicatif non privilegie.

Le reverse proxy HTTPS, l'isolation reseau,
le rate limiting et la protection atomique
contre le rejeu QR fonctionnent ensemble.

La compatibilite technique locale est demontree
dans le perimetre des tests documentes.
