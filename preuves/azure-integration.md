# Integration securisee Azure - Roles B et C

Date : 25 decembre 2026

## 1. Objectif

Valider l'integration technique du backend CoWork avec
l'infrastructure Azure staging et les controles de securite
du Role C.

Documents complementaires :

- [Bootstrap Terraform Azure](azure-bootstrap.md)
- [Infrastructure Azure staging](azure-staging.md)
- [Pipeline Secure CD](azure-secure-cd.md)

## 2. Tests applicatifs et PostgreSQL

Les tests locaux ont ete executes avec Node.js 22
dans un environnement Docker isole.

| Controle | Resultat |
|---|---|
| Suites unitaires | 16/16 |
| Tests unitaires | 223/223 |
| Suites integration PostgreSQL | 2/2 |
| Tests integration PostgreSQL | 12/12 |
| Total suites | 18/18 |
| Total tests | 235/235 |
| Build TypeScript | PASS |
| ESLint | 0 erreur, 14 avertissements |
| npm audit production | 0 vulnerabilite |
| npm audit global | 18 vulnerabilites moderees de developpement |

Les tests PostgreSQL couvrent notamment :

- Persistance des reservations.
- Controle des prix.
- Protection IDOR.
- Prevention du double booking concurrent.
- Rollback transactionnel.
- Prevention du rejeu QR.
- Interdiction UPDATE et DELETE sur qr_scans.

Les tests PostgreSQL ont utilise une base reelle isolee
avec le role applicatif cowork_app.

Les 12 tests ont ete executes avec une preparation manuelle
du conteneur PostgreSQL. Le cycle Jest officiel de CI reste
a confirmer apres les derniers correctifs de nettoyage.

Les captures des tests unitaires et PostgreSQL ne sont
pas disponibles dans le dossier de preuves actuel.
Les resultats proviennent des sorties terminal observees.

## 3. Securisation des images Docker

Trois images ont ete construites et analysees :

- API Node.js.
- PostgreSQL.
- Nginx.

Les images de base sont referencees par digest SHA-256.

### Vulnerabilites initiales

| Image | HIGH | CRITICAL |
|---|---:|---:|
| PostgreSQL | 32 | 1 |
| Nginx | 9 | 0 |

Ces valeurs correspondent aux occurrences signalees
par Trivy lors des scans initiaux.

Preuves :

- [PostgreSQL avant correction](azure-postgresql-trivy-before.jpg)
- [Nginx avant correction](azure-nginx-trivy-before.jpg)
- [Echec du security gate](azure-dependencies-security-gate-fail.jpg)

### Corrections

- Mise a jour des composants BusyBox vulnerables.
- Reconstruction de gosu 1.20 avec Go 1.27.5.
- Verification du commit source de gosu.
- Suppression des outils de compilation de l'image finale.
- Execution des trois services sans privileges root.
- Configuration Nginx compatible avec un utilisateur non-root.
- Adaptation des permissions TLS PostgreSQL.

### Resultats apres correction

| Image | HIGH | CRITICAL | Gate |
|---|---:|---:|---|
| API | 0 | 0 | PASS |
| PostgreSQL | 0 | 0 | PASS |
| Nginx | 0 | 0 | PASS |

Scans effectues avec Trivy 0.69.3,
sans exclusion des vulnerabilites non corrigees.

Preuves :

- [Construction gosu](azure-postgresql-gosu-build-pass.jpg)
- [PostgreSQL apres correction](azure-postgresql-trivy-after.jpg)
- [Nginx apres correction](azure-nginx-trivy-after.jpg)
- [Scans finaux des dependances](azure-dependencies-final-scan-pass.jpg)

La capture individuelle du scan API est manquante.
Le resultat a ete observe dans le terminal.

## 4. Durcissement des conteneurs

| Service | UID | Capabilities | NoNewPrivs | Read-only |
|---|---:|---|---|---|
| API | 1000 | ALL dropped | Active | Oui |
| PostgreSQL | 70 | ALL dropped | Active | Non |
| Nginx | 101 | ALL dropped | Active | Oui |

Les trois services utilisent Seccomp et ne disposent
d'aucune capability effective.

PostgreSQL conserve les acces en ecriture necessaires
a son fonctionnement.

Preuves :

- [Gate non-root avant correction](azure-dependencies-nonroot-before.jpg)
- [Gate non-root apres correction](azure-dependencies-nonroot-after.jpg)
- [Configuration Compose](azure-dependencies-nonroot-compose.jpg)
- [Validation locale des services](azure-nonroot-compose-full-pass.jpg)
- [Validation runtime Azure](azure-final-nonroot-runtime-pass.jpg)

## 5. Publication dans Azure Container Registry

Les trois images candidates ont ete publiees dans ACR.

Les images deployees sont referencees par digest,
et non uniquement par tag.

La VM utilise son identite managee avec le role AcrPull.
Les identifiants administrateur ACR sont desactives.

Preuves :

- [Publication des dependances](azure-dependencies-acr-push-pass.jpg)
- [Verification des digests](azure-dependencies-acr-digests-pass.jpg)
- [Images du deploiement final](azure-nonroot-deployment-images-pass.jpg)

## 6. Deploiement reel sur Azure

Le deploiement a ete realise sur la VM staging
avec Azure Run Command, sans acces SSH entrant.

Les secrets sont recuperes depuis Azure Key Vault
par l'identite managee de la VM.

Une sauvegarde PostgreSQL a ete realisee avant
le passage aux images non-root.

Resultats :

- API : healthy.
- PostgreSQL : healthy.
- Nginx : running.
- Volume PostgreSQL conserve.
- Port HTTPS 443 publie.
- Aucun port API ou PostgreSQL publie directement.

Preuves :

- [Preflight de mise a niveau](azure-staging-upgrade-preflight-pass.jpg)
- [Sauvegarde PostgreSQL](azure-staging-backup-pass.jpg)
- [Transfert des fichiers](azure-nonroot-deployment-transfer-pass.jpg)
- [Deploiement final](azure-nonroot-deployment-success.jpg)
- [Etat des conteneurs](azure-nonroot-containers-healthy.jpg)

## 7. Validation HTTPS

| Controle | Resultat |
|---|---|
| HTTPS TLS 1.2 | PASS |
| HTTPS TLS 1.3 | PASS |
| TLS 1.0 | Rejete par le serveur |
| TLS 1.1 | Rejete par le serveur |
| HSTS | Present |
| Verification du certificat | PASS |
| Acces HTTPS externe depuis IP autorisee | HTTP 200 |

Le certificat HTTPS utilise une autorite privee dediee.
Le test externe a utilise cette autorite de confiance,
sans desactivation de la verification TLS.

Preuves :

- [HTTPS final](azure-final-https-pass.jpg)
- [HTTPS externe](azure-final-external-https-pass.jpg)
- [Integrite de la CA](azure-final-ca-integrity-pass.jpg)

## 8. Validation PostgreSQL TLS

Une connexion de test depuis le conteneur API a confirme :

- TLS 1.3.
- TLS_AES_256_GCM_SHA384.
- Chiffrement 256 bits.
- Utilisateur cowork_app.
- Aucun privilege superuser, createdb ou createrole.
- Connexion sans TLS rejetee.
- Autorite non approuvee rejetee.

La connexion de test utilise les parametres TLS
et les certificats du conteneur API.

Preuves :

- [PostgreSQL TLS final](azure-final-postgresql-tls-pass.jpg)
- [Rejet du trafic non chiffre](azure-postgresql-nonroot-plaintext-rejected.jpg)
- [Permissions TLS et volume](azure-final-tls-permissions-volume-pass.jpg)

## 9. Protection des metriques

| Requete | Resultat |
|---|---|
| Sans token | HTTP 401 |
| Token invalide | HTTP 401 |
| Token valide | HTTP 200 |

Aucune valeur de token ne doit apparaitre dans les preuves.

Preuve : [Protection des metriques](azure-final-metrics-pass.jpg)

## 10. Isolation reseau

- Nginx connecte au reseau frontend.
- API connectee aux reseaux frontend et backend.
- PostgreSQL connecte uniquement au backend.
- Reseau backend interne.
- Aucun port SSH en ecoute.
- Acces HTTPS limite par le NSG a l'IP autorisee.

Preuve : [Isolation reseau](azure-final-network-security-pass.jpg)

## 11. Limites et risques residuels

- L'integration fonctionnelle complete de l'authentification
  du Role A reste necessaire.
- Les routes protegees restent fermees par defaut.
- Les scans representent l'etat des bases de vulnerabilites
  au moment de leur execution.
- Les dependances de developpement moderement vulnerables
  restent a surveiller.
- Certains paquets systeme ne sont pas verrouilles par version.
- La signature du code source gosu n'a pas ete verifiee.
- Les certificats utilisent des autorites privees.
- Les cles des CA restent sur la VM avec acces root uniquement.
- Aucun renouvellement automatique des certificats.
- Aucun mecanisme automatique de revocation des certificats.
- Les secrets injectes dans les conteneurs restent accessibles
  aux administrateurs Docker.
- La sauvegarde PostgreSQL reste sur le meme disque.
- Le catalogue de sauvegarde a ete valide sur Azure. La restauration
  complete est validee en local depuis le 26/12
  ([test](azure-postgresql-restore-test.txt)) et reste a executer
  sur Azure avant le premier CD.
- Aucun rollback automatique.
- Le redemarrage force des conteneurs peut provoquer
  une interruption temporaire.
- Le dernier correctif de redemarrage force est valide
  syntaxiquement, mais pas encore teste sur Azure.
- Le CD OIDC complet reste a executer.

## 12. Conclusion

L'integration technique B+C et le deploiement manuel
securise sur Azure ont ete valides.

Les controles TLS, reseau, metriques, privileges Docker
et PostgreSQL ont ete executes sur le staging reel.

La validation fonctionnelle complete et l'automatisation
OIDC de bout en bout restent des etapes distinctes.

## 13. Validation finale Gitleaks

Un scan Gitleaks 8.21.2 a ete execute sur les
266 fichiers indexes dans Git.

Le scan initial a detecte un faux positif dans
infra/azure/deploy/test-metrics.sh.

Regle : curl-auth-header.

La valeur detectee etait un token volontairement
invalide utilise pour tester le rejet HTTP 401.

Correction :

- Suppression du token de test code en dur.
- Generation dynamique avec OpenSSL.
- Conservation du controle HTTP 401.
- Aucune exception Gitleaks ajoutee.
- Validation syntaxique Bash reussie.

| Controle | Avant | Apres |
|---|---|---|
| Detections Gitleaks | 1 | 0 |
| Code retour | 1 | 0 |
| Security gate | FAIL | PASS |

Preuves :

- [Detection initiale](azure-integration-gitleaks-fail.jpg)
- [Scan final sans detection](azure-integration-gitleaks-pass.jpg)

Le scan porte sur les fichiers indexes et ne garantit
pas l'absence de secrets dans les captures d'ecran.

La version modifiee du test des metriques reste
a confirmer lors du prochain deploiement Azure.

## 14. Incident CI : reservation concurrente

### Constat

Lors de la CI initiale de la PR #70 (run CI #199), le job
tests-integration a echoue sur
tests/integration/spaces-bookings-pg.test.ts :
"utilise no_double_booking pour arbitrer deux insertions
concurrentes". Resultat attendu [201, 409], recu [201, 500].
Bilan : 11 tests reussis sur 12.

Preuve : [Echec CI](azure-integration-ci-tests-fail.jpg)

### Diagnostic

- Le code a ete inspecte : contrainte EXCLUDE USING gist
  no_double_booking dans db/init/01-schema.sql ;
  PgBookingsRepository.create ouvre une transaction, verrouille
  la disponibilite, insere, puis fait COMMIT ou ROLLBACK.
  Le SQLSTATE 23P01 est converti en 409 ; les autres erreurs
  ne sont pas masquees.
- Une boucle locale sur une base reutilisee a produit un echec
  (tour 5/10). La base avait accumule des reservations. Cet echec
  local est un effet de contamination de la base. Il ne constitue
  PAS une reproduction du HTTP 500 de la CI.
  Capture conservee pour memoire :
  [Boucle locale sur base reutilisee](azure-integration-concurrency-reproduction.jpg)
- Cas concurrent isole : le SQLSTATE 23P01 est observe et le
  test passe (tours 8 a 10).
  Preuve : [Cas isole](azure-integration-concurrency-isolated-pass.jpg)
- Suite avec base propre (TRUNCATE avant chaque run) : 10
  executions de 7 tests, 70/70 reussis.
  Preuves : [Run 08](azure-integration-concurrency-clean-run08-pass.jpg),
  [Run 09](azure-integration-concurrency-clean-run09-pass.jpg),
  [Run 10](azure-integration-concurrency-clean-run10-pass.jpg)
- La trace temporaire BOOKING_DIAGNOSTIC_SQLSTATE a ete retiree
  (git restore). Aucun correctif metier n'a ete ajoute.

### Etat actuel et limites

- Apres relance, la PR #70 affiche 17/17 controles verts,
  dont CI / tests-integration, sur le commit dca0903.
- La cause du HTTP 500 initial n'est pas demontree pour le run #199
  (SQLSTATE non capture). Une cause probable, un deadlock 40P01, a ete
  reproduite le 26/12 : voir "Correctif du role B et verification".
  L'echec est intermittent et n'a pas ete reproduit sur base
  propre. Ce n'est pas un bug corrige : une relance reussie
  ne prouve pas l'absence de la cause.
- Les captures de run 08 a 10 montrent des lignes
  BOOKING_DIAGNOSTIC_SQLSTATE issues de la trace temporaire,
  dont des 23503 et un UNKNOWN. Ces lignes proviennent d'autres
  scenarios du fichier de test ; leur origine exacte n'a pas ete
  recoupee test par test.
- Le role B a ete informe de l'intermittence (a confirmer
  par un commentaire de la PR #70).
- En cas de recidive : ne pas affaiblir l'assertion [201, 409],
  ne pas convertir tous les SQLSTATE en 409, reproduire sur un
  conteneur PostgreSQL 16 neuf avec le role B, journaliser
  uniquement le SQLSTATE, l'etape et le request-id, et traiter
  separement 40P01 et 40001 (strategie de retry a definir).

### Correctif du role B et verification (26/12/2026)

Commit e5c0926 (role B, PR #59, 13/13 checks) integre par merge
commit dans integration/azure-role-b-c : le SHA d'origine est
conserve, ce qui evite un doublon lors des fusions suivantes.
Seuls `src/repositories/pg-bookings.ts` et son test unitaire
changent ; ni le schema, ni les roles, ni la configuration TLS.

Le correctif :

- prend `pg_advisory_xact_lock(hashtext(space_id))` avant le
  `FOR SHARE`, ce qui serialise les creations d'un meme espace,
  y compris des creneaux partiellement chevauchants ;
- rejoue la transaction une seule fois sur 40P01 ou 40001 ;
- conserve 23P01 -> 409 et laisse toute autre erreur visible.

Verification par le role C, 8 executions de la suite d'integration,
chacune sur un conteneur PostgreSQL 16 neuf, role `cowork_app`
(non superuser) :

| Controle | Resultat |
|---|---|
| Suite officielle (12 tests) | 12/12 a chaque execution |
| Tests unitaires | 223/223 |
| Repository : meme creneau, 2 requetes concurrentes, 40 tours | 1 reservation par tour |
| Repository : 8 requetes concurrentes sur un creneau | 1 reservation |
| Creneaux adjacents d'un espace, meme creneau sur 2 espaces | Tous acceptes |
| SQL avec verrou, creneau identique (120 tours) | 0 deadlock ; 1 succes + 1 23P01 par tour |
| SQL avec verrou, chevauchement partiel (320 tours) | 0 deadlock ; 1 succes + 1 23P01 par tour |
| SQL sans verrou (ancienne sequence), creneau identique | 6 deadlocks 40P01 sur 240 transactions |
| SQL sans verrou, chevauchement partiel | 23 deadlocks 40P01 sur 640 transactions |
| Double reservation (tous scenarios) | 0 |
| Verrous consultatifs residuels | 0 |
| Droits qr_scans de cowork_app | INSERT oui, UPDATE et DELETE refuses |

Interpretation :

- Sans le verrou, deux insertions concurrentes peuvent produire
  un deadlock 40P01 autour de la contrainte d'exclusion
  `no_double_booking`. L'ancien code ne traitait pas 40P01 et
  renvoyait donc un HTTP 500. Ce mecanisme est compatible avec le
  symptome [201, 500] du run CI #199 et en est la cause probable.
- Ce n'est pas une preuve pour le run #199 : son SQLSTATE n'a pas
  ete capture. Les campagnes SQL ajoutent `pg_sleep(0.02)` pour
  elargir la fenetre de concurrence ; la frequence observee n'est
  donc pas celle de la CI.
- Les creneaux de l'API font exactement une heure, alignes sur
  l'heure (09:00-17:00 UTC) : un chevauchement partiel ne peut pas
  venir de l'API. Il a ete teste au niveau SQL.
- Le test de diagnostic etait temporaire, non commite et supprime.
  Proposition au role B : ajouter un test officiel de chevauchement
  partiel au niveau SQL.

TLS : le correctif ne modifie ni `src/db.ts` ni `src/config.ts`.
Sur Azure, la configuration versionnee (`docker-compose.azure.yml`)
fixe `DATABASE_SSL=true` et `DATABASE_SSL_CA_FILE=/etc/postgresql-ca/ca.crt`
(CA montee depuis `db/tls/certs/ca.crt`, `rejectUnauthorized: true`,
parametres TLS interdits dans `DATABASE_URL`). La valeur effective
dans le conteneur API est verifiee par `test-postgresql-tls.sh` a
chaque CD ; elle n'a pas pu etre relue sur la VM, desallouee.
