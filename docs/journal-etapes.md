# Journal des étapes (rôle B)

> Une entrée par étape. Sert de base au rapport final.

## Modèle d'entrée

### Étape NN — titre (date)
- **Objectif :**
- **Ce qui a été fait :**
- **Fichiers modifiés :**
- **Choix techniques et justification :**
- **Tests exécutés et résultats :**
- **Captures prévues (chemin dans `images/`) :**
- **Difficultés rencontrées et solutions :**
- **Validé par l'utilisateur le :**

### Étape 02a - Espaces et disponibilités (2026-08-26)
- **Objectif :** exposer la liste des espaces et leurs créneaux.
- **Ce qui a été fait :** routes GET, validation des paramètres et requêtes, dépôt en mémoire et tests Supertest.
- **Fichiers modifiés :** src/app.ts, src/routes/spaces.ts, src/repositories/spaces.ts, src/schemas/spaces.ts, tests/spaces.test.ts.
- **Choix techniques :** créneaux de démonstration de 9 h à 17 h UTC. Interface asynchrone pour un futur dépôt PostgreSQL.
- **Tests exécutés et résultats :** npm run lint et npm run build réussis. npm test : 4 suites, 23 tests réussis.
- **Captures prévues :** terminal après npm test, images/02-routes/01-tests-apres.png.
- **Difficultés et solutions :** schéma PostgreSQL absent, données de démonstration en mémoire. Authentification globale du contrat à intégrer avec A.
- **Validation :** en attente.

### Étape 02b - Réservations, partie métier (2026-08-26)
- **Objectif :** préparer le dépôt mémoire et les données de réservation.
- **Travaux :** dépôt asynchrone, prix calculé depuis le tarif de l’espace, créneaux d’une heure, schéma de création et tests métier.
- **Fichiers :** src/repositories/bookings.ts, src/schemas/bookings.ts, tests/bookings-repository.test.ts.
- **Tests :** lint et build réussis, 5 suites et 27 tests réussis.
- **Choix :** vérification et insertion synchrones dans le dépôt mémoire pour éviter les doublons dans un processus.
- **Limites :** routes HTTP et intégration de l’identité en attente. Une base partagée demandera une garantie transactionnelle.
- **Validation :** en attente.

### Étape 02b - Routes HTTP de réservation (2026-12-18)
- **Objectif :** exposer la création et la lecture d'une réservation, sans remplacer l'authentification du rôle A.
- **Ce qui a été fait :** `POST /bookings`, `GET /bookings/:bookingId`, prix serveur, rejet du prix client, créneau d'une heure, 409 si le créneau est pris, 404 si la réservation appartient à un autre utilisateur. Sans `requireAuth`, les deux routes répondent 401.
- **Fichiers modifiés :** src/app.ts, src/routes/bookings.ts, tests/bookings.test.ts.
- **Choix techniques et justification :** le middleware d'identité est injecté (`AppDependencies.requireAuth`). Il est absent du dépôt : le comportement par défaut refuse l'accès. Le rôle A branchera `src/middleware/auth.ts` en posant `req.userId`. La lecture d'une réservation étrangère renvoie le même 404 qu'une réservation inconnue.
- **Tests exécutés et résultats :** npm run lint réussi, npm run build réussi, npm test : 6 suites, 35 tests réussis. Deux tests de couverture ajoutés ensuite : POST parallèles (une 201, une 409) et GET sans `req.userId`.
- **Captures prévues :** terminal après npm test, images/02-routes/02-bookings-http-apres.png.
- **Difficultés rencontrées et solutions :** `requireAuth` est introuvable sur toutes les branches. Aucune authentification définitive n'a été écrite.
- **Validé par l'utilisateur le :** en attente.

### Étape 02c - Synchronisation des disponibilités (2026-08-26)
- **Objectif :** refléter les réservations actives dans les créneaux proposés.
- **Travaux :** dépôt partagé dans createApp, recherche des chevauchements et annulation en mémoire, règles horaires UTC communes.
- **Fichiers :** src/app.ts, src/repositories/bookings.ts, src/repositories/spaces.ts, src/routes/spaces.ts, src/schemas/bookings.ts, src/services/slots.ts, tests/availability-bookings.test.ts.
- **Choix :** réutiliser la recherche de chevauchement pour les conflits et la disponibilité. Les horaires proposés vont de 9 h à 17 h UTC.
- **Tests :** lint et build réussis. npm test : 7 suites, 41 tests réussis.
- **Captures prévues :** terminal après npm test, images/02-routes/02-disponibilites-apres.png.
- **Difficultés :** documents PDF non extraits faute d’outil local disponible. Persistance et concurrence entre processus restent à coordonner avec C.
- **Validation :** en attente.

### Étape 02d - Documentation métier OpenAPI (2026-08-26)
- **Objectif :** compléter les exemples des échanges espaces et réservations.
- **Travaux :** exemples de Space, Slot, CreateBookingRequest et Booking, description des horaires UTC.
- **Fichier :** openapi.yaml.
- **Vérifications :** chargement YAML réussi, lint et build réussis, 41 tests réussis.
- **Limites :** annulation HTTP et QR non réalisés. Contrat d’annulation et intégration du paiement à coordonner avec l’équipe.
- **Validation :** en attente.

### Étape 04a - Transition markPaid du dépôt (2026-12-19)
- **Objectif :** permettre le passage d'une réservation de pending à paid, sans toucher au contrat Stripe (rôle A).
- **Ce qui a été fait :** méthode markPaid(id) ajoutée à l'interface BookingsRepository et à InMemoryBookingsRepository. Seule la transition pending → paid est autorisée ; undefined si réservation inexistante, déjà payée ou annulée.
- **Fichiers modifiés :** src/repositories/bookings.ts, tests/bookings-repository.test.ts.
- **Choix techniques et justification :** garde status !== "pending" avant mutation, copie défensive retournée. Méthode additive : aucun consommateur existant du dépôt n'est impacté. Elle n'est appelée par aucune route : le branchement appartient au paiement du rôle A.
- **Tests exécutés et résultats :** npx jest tests/bookings-repository.test.ts : 10/10 (preuve preuves/03-qr-routes/01-markPaid-tests.log). Lint, build, git diff --check verts.
- **Captures prévues :** images/03-qr-routes/01-markPaid-apres.png (terminal du run ciblé).
- **Difficultés rencontrées et solutions :** l'écriture initiale du test via PowerShell a introduit un CRLF final et un BOM ; corrigés par réécriture binaire (fichier en LF, sans BOM).
- **Validé par l'utilisateur le :** en attente.

### Étape 04b - Schéma strict du body de vérification QR (2026-12-19)
- **Objectif :** valider strictement le body de POST /qr/verify avant toute route.
- **Ce qui a été fait :** src/schemas/qr.ts avec verifyQrBody = z.object({ token: z.string().min(1) }).strict().
- **Fichiers modifiés :** src/schemas/qr.ts (nouveau), tests/qr.test.ts (6 tests safeParse du schéma).
- **Choix techniques et justification :** fichier de schéma dédié au domaine QR, même convention que spaces/bookings ; tout échec produit le 400 validation_error standard via l'errorHandler existant.
- **Tests exécutés et résultats :** npx jest tests/qr.test.ts : 19/19 (preuve preuves/03-qr-routes/02-schema-verifyQrBody-tests.log). Lint, build, git diff --check verts.
- **Captures prévues :** néant (couvert par la capture du run complet).
- **Difficultés rencontrées et solutions :** ligne vide parasite en fin de fichier de test supprimée ; encodage normalisé sans BOM, fin LF.
- **Validé par l'utilisateur le :** en attente.

### Étape 04c - Route GET /bookings/:id/qr (2026-12-19)
- **Objectif :** émettre le QR d'accès d'une réservation payée, au propriétaire uniquement.
- **Ce qui a été fait :** route dans createBookingsRouter : requireAuth, validation UUID, 404 identique pour réservation inexistante ou appartenant à un autre utilisateur, 402 payment_required si status !== "paid", sinon signQr({ bid, nbf, exp }, config.qrSigningKey) et réponse minimale { token, validFrom, validUntil }.
- **Fichiers modifiés :** src/routes/bookings.ts, tests/bookings.test.ts (6 tests HTTP).
- **Choix techniques et justification :** nbf/exp dérivés de startsAt/endsAt de la réservation ; même pattern de 404 indistinguable que GET /bookings/:id pour ne pas révéler l'existence d'une réservation.
- **Tests exécutés et résultats :** npx jest tests/bookings.test.ts : 31/31 dont 401, UUID invalide, 404 générique, IDOR masqué, 402 pending, 200 avec vérification cryptographique du token (bid, nbf, exp, jti) (preuve preuves/03-qr-routes/03-get-bookings-qr-tests.log). Lint, build, git diff --check verts.
- **Captures prévues :** images/03-qr-routes/02-get-qr-apres.png.
- **Difficultés rencontrées et solutions :** le test nominal échouait d'abord parce que verifyQr sans nowSec utilisait l'horloge réelle alors que le créneau du slot est futur ; corrigé en injectant nowSec = nbf + 10 s, convention des tests du service QR. Aucun appel HTTP ne peut encore produire un statut paid : markPaid attend le branchement du paiement du rôle A.
- **Validé par l'utilisateur le :** en attente.

### Étape 04d - Route POST /qr/verify (2026-12-19)
- **Objectif :** vérifier un QR à l'entrée, réservé au rôle gestionnaire, avec anti-rejeu.
- **Ce qui a été fait :** nouveau src/routes/qr.ts (createQrRouter) et montage dans src/app.ts avec injection scanStore et requireManager. Chaîne requireAuth puis requireManager ; requireManager absent → 403 forbidden (fail-closed, aucun stub permissif). Body validé par verifyQrBody ; verifyQr avec config.qrSigningKey ; markUsed(jti) uniquement après validation cryptographique et temporelle ; réponses { valid: true, bookingId } ou { valid: false, reason } avec les raisons du service (malformed, bad_signature, not_yet_valid, expired) et already_used produite par la route via le ScanStore, conformément au schéma QrVerification.
- **Fichiers modifiés :** src/routes/qr.ts (nouveau), src/app.ts, tests/qr-route.test.ts (nouveau).
- **Choix techniques et justification :** ScanStore créé une fois par application (anti-rejeu partagé entre requêtes) ; simulateurs de middleware manager uniquement dans les tests, jamais dans src/.
- **Tests exécutés et résultats :** npx jest tests/qr-route.test.ts : 11 tests d'accès, de validation, de raisons et de replay, complétés ensuite par le test 429 de l'étape 04f (12/12 au final ; preuve preuves/03-qr-routes/04-post-qr-verify-tests.log). Lint, build, git diff --check verts.
- **Captures prévues :** images/03-qr-routes/03-post-verify-apres.png.
- **Difficultés rencontrées et solutions :** aucun middleware manager n'existe (rôle A) : la route reste inaccessible en production tant que A ne livre pas requireManager posant req.userRole ; comportement voulu et testé.
- **Validé par l'utilisateur le :** en attente.

### Étape 04e - Alignement OpenAPI des routes QR (2026-12-19)
- **Objectif :** mettre le contrat en cohérence avec les réponses réellement renvoyées.
- **Ce qui a été fait :** openapi.yaml uniquement : "400" ajouté sur GET /bookings/{bookingId}/qr et POST /qr/verify ; "403" retiré sur GET (le 404 générique couvre inexistant et IDOR) ; body de /qr/verify rendu strict (additionalProperties: false, token minLength: 1) ; required ajouté sur QrToken (token, validFrom, validUntil) et QrVerification (valid). L'enum des reasons (malformed, bad_signature, not_yet_valid, expired, already_used) était déjà exact et inchangé.
- **Fichiers modifiés :** openapi.yaml.
- **Choix techniques et justification :** aucune création de composant, aucune modification du contrat Stripe (Payment) ni des contrats des autres rôles.
- **Tests exécutés et résultats :** validateur du job CI openapi-valide (python + openapi-spec-validator) : « openapi.yaml valide », exit 0 (preuve preuves/03-qr-routes/09-openapi-validation.log). git diff --check vert.
- **Captures prévues :** images/03-qr-routes/04-openapi-valide-apres.png.
- **Difficultés rencontrées et solutions :** aucune.
- **Validé par l'utilisateur le :** en attente.

### Étape 04f - Limitation de débit dédiée de POST /qr/verify (2026-12-19)
- **Objectif :** satisfaire l'exigence P2 « limite plus stricte sur /qr/verify ».
- **Ce qui a été fait :** limiter 10 req/min/IP créé dans createQrRouter (MemoryStore propre à l'instance), option rateLimit injectable via AppDependencies.qrVerifyRateLimit, middleware placé avant requireAuth ; handler 429 { error: { code: "too_many_requests", message: "Trop de requêtes" } } identique à POST /bookings.
- **Fichiers modifiés :** src/routes/qr.ts, src/app.ts, tests/qr-route.test.ts (test de la 11e requête → 429).
- **Choix techniques et justification :** pattern repris du limiter POST /bookings ; chaque test garde sa propre application donc son propre compteur. Le limiter global 100 req/min de app.ts est inchangé.
- **Tests exécutés et résultats :** npx jest tests/qr-route.test.ts : 12/12 ; npm test : 9 suites, 104/104 ; npm run lint et npm run build verts ; git diff --check vert (preuves preuves/03-qr-routes/04-post-qr-verify-tests.log, 05-suite-complete-npm-test.log, 06-lint.log, 07-build.log, 08-git-diff-check.log).
- **Captures prévues :** images/03-qr-routes/05-rate-limit-429-apres.png.
- **Difficultés rencontrées et solutions :** avertissement ESLint security/detect-object-injection sur l'indexation tokens[i] ; réécrit avec slice/at(-1). trust proxy non traité : à coordonner avec C pour un déploiement derrière proxy.
- **Validé par l'utilisateur le :** en attente.

### Étape 04g - Vérifications transverses et scan local de secrets (2026-12-19)
- **Objectif :** consolider les preuves du lot QR.
- **Ce qui a été fait :** exécution et archivage des sorties réelles (commande + date + exit code) dans preuves/03-qr-routes/ (logs 01 à 10). Scan Gitleaks local via Docker, image épinglée zricethezav/gitleaks:v8.18.4 (parité avec le job CI secrets-scan), commande detect --source /repo --redact -v sur le dépôt monté avec son .git.
- **Fichiers modifiés :** aucun fichier de code ; ajouts dans preuves/ uniquement (dossier non suivi par Git).
- **Choix techniques et justification :** --redact conservé : aucun secret affiché ni journalisé en clair ; aucun scan fabriqué à partir de résultats antérieurs.
- **Tests exécutés et résultats :** npm test : 9 suites, 104/104 ; lint et build verts ; openapi.yaml valide ; git diff --check vide ; Gitleaks v8.18.4 : 18 commits scanned, no leaks found, exit 0 (preuve preuves/03-qr-routes/10-gitleaks-local.log).
- **Captures prévues :** images/03-qr-routes/06-suite-complete-apres.png ; capture de la page GitHub Actions du job secrets-scan après push (à venir).
- **Difficultés rencontrées et solutions :** binaire gitleaks absent du poste ; scan exécuté via Docker déjà installé. Verdict CI secrets-scan non encore observable : push non effectué.
- **Validé par l'utilisateur le :** en attente.

### Étape 05 - Branchement serveur de PgScanStore (2026-12-20)
- **Objectif :** créer le Pool et injecter PgScanStore au démarrage, sans toucher au repository ni à app.ts.
- **Travaux :** server.ts crée le Pool depuis config.databaseUrl, instancie PgScanStore(pool), le passe à createApp ; fermeture propre sur SIGTERM (server.close puis pool.end). Sans DATABASE_URL, InMemoryScanStore reste utilisé.
- **Fichiers :** src/server.ts uniquement.
- **Vérifications :** build/lint verts ; suite complète 123/123 (10 suites) ; aucun test modifié.
- **Validation :** validée par l'utilisateur après revue du fichier de test du repository (assertions SQL, params $1/$2, erreur 23503).

### Étape 06 - Tests d'intégration PgScanStore contre PostgreSQL réel (2026-12-20)
- **Objectif :** prouver l'anti-rejeu QR sur PostgreSQL (UNIQUE(jti), 23503, permissions cowork_app) sans dépendre du schéma de C non encore livré.
- **Travaux :** conteneur éphémère cowork-test-pg (port hôte 5433, image postgres:16-alpine), schéma provisoire docker/test-pg/init.sql (rôle cowork_app INSERT/SELECT uniquement, sans UPDATE/DELETE), config Jest dédiée jest.integration.config.js + script npm test:integration, globalSetup/globalTeardown (démarrage/arrêt/suppression du seul conteneur nommé), 5 cas d'intégration (premier scan true, rejeu false, 23503 vers BookingNotFoundError, UPDATE et DELETE refusés 42501), skip explicite hors environnement d'intégration pour préserver la suite unitaire et la CI. Détection et correction d'une course pg_isready (prêt socket pendant l'init alors que le port TCP n'écoute pas) remplacée par une attente sur connexion applicative réelle. Inspection de l'environnement réel de C sur origin/main (compose 127.0.0.1:5433, schéma qr_scans conforme, 02-roles.sh accordant UPDATE/DELETE à cowork_app : écart signalé à corriger avec C ; tests 4/5 à envelopper dans BEGIN/ROLLBACK lors du passage à la vraie base).
- **Fichiers :** docker/test-pg/init.sql (provisoire, à supprimer au passage à la base de C), jest.integration.config.js, tests/integration/setup.ts, tests/integration/teardown.ts, tests/integration/qr-scan-pg.test.ts, package.json (script test:integration). Fichiers à supprimer après décision : docker/test-pg/init.sql ; recommandations .gitignore (.cowork-test-pg.env) et jest.config.js (exclusion /integration/) en attente d'accord.
- **Vérifications :** intégration 5/5 (preuves/06-integration-qr/integration-run.log) ; suite unitaire 10 PASS + 1 skipped, 123 PASS + 5 skipped (unit-run.log) ; lint et build verts ; conteneur éphémère supprimé, .cowork-test-pg.env absent, hyperswitch-pg-1 intact (5432 jamais contacté). Revue en lecture seule fournie sur demande (contenus, diffs, analyse cas 4/5 = tests de permissions directs assumés).
- **Captures prévues :** images/06-integration-qr/01-run-integration-apres.png, 02-suite-unitaire-apres.png, 03-lint-apres.png, 04-build-apres.png, 05-conteneur-absent-apres.png.
- **Difficultés rencontrées et solutions :** course pg_isready corrigée par attente applicative ; suite unitaire cassée par discovery de tests/integration/ corrigée par describe.skip conditionnel sans toucher jest.config.js ; avertissements eslint security/detect-non-literal-fs-filename neutralisés par désactivations commentées (chemins statiques __dirname) ; sorties PowerShell instables résolues par journaux archivés dans preuves/ (mojibake d'affichage sans impact sur les verdicts).
- **Validation :** résultats encourageants, revue détaillée fournie ; validation finale en attente après bascule prévue vers la vraie base cowork (abandon du PostgreSQL provisoire, lecture APP_DB_PASSWORD sans affichage, BEGIN/ROLLBACK pour UPDATE/DELETE, fixture par SELECT d'un booking existant).

### Étape 07 - TRUST_PROXY et TLS PostgreSQL (2026-12-20)
- **Objectif :** configurer le proxy de confiance Express et le TLS du Pool PostgreSQL via variables d'environnement validées, en préservant le comportement local par défaut.
- **Travaux :** src/config.ts : TRUST_PROXY (regex entier >= 0, transform en nombre, défaut 0) et DATABASE_SSL (enum true/false, défaut false) + superRefine DATABASE_SSL=true exige DATABASE_URL ; exposition config.trustProxy / config.databaseSsl. src/app.ts : app.set("trust proxy", config.trustProxy) placé avant helmet/CORS/body-parser/limitateurs pour que req.ip reflète le client réel. src/db.ts (nouveau) : poolOptions/createPool centralisent les options du Pool ; ssl fourni uniquement si DATABASE_SSL=true avec rejectUnauthorized: true (vérification stricte du certificat, jamais désactivée) ; null/undefined sans DATABASE_URL. src/server.ts : le Pool vient de createPool(config) ; PgScanStore inchangé. Tests : tests/config.test.ts (TRUST_PROXY : 0/1/3 acceptés ; -1, 1.5, "true", vide refusés ; DATABASE_SSL : true sans URL refusé, true+URL accepté, false sans URL accepté, "yes"/"1" refusés) et tests/runtime-config.test.ts (poolOptions/createPool sans/avec TLS, Pool stubé sans connexion réseau ; app.set trust proxy à 0 par défaut et à la valeur d'environnement ; types exposés par config). Documentation : .env.example (TRUST_PROXY=0, DATABASE_SSL=false, exemple DATABASE_URL factice) et README.md (table de configuration fail-closed). Aucune requête SQL, aucun conteneur, aucun accès à la base de C ; repository PgScanStore non modifié.
- **Fichiers :** src/config.ts, src/app.ts, src/db.ts, src/server.ts, tests/config.test.ts, tests/runtime-config.test.ts, .env.example, README.md, docs/journal-etapes.md, docs/journal-ia.md, preuves/07-trust-proxy-tls/*.
- **Vérifications :** tests ciblés config + runtime-config verts ; suite unitaire complète verte ; lint et build verts (journaux dans preuves/07-trust-proxy-tls/). Captures prévues : images/07-trust-proxy-tls/01-tests-cibles-apres.png, 02-suite-complete-apres.png, 03-lint-apres.png, 04-build-apres.png.
- **Validation :** en attente.

### Étape 07b - Durcissement TLS : CA prive et paramètres d'URL interdits (2026-12-20)
- **Objectif :** fermer les deux écarts TLS identifies en revue : CA prive non fourni a node-postgres, et contournement possible via sslmode/ssl dans DATABASE_URL.
- **Travaux :** src/config.ts : helpers forbiddenTlsQueryParam/isPemCertificateFile (+ constante FORBIDDEN_DB_URL_QUERY_KEYS : sslmode, ssl, sslcert, sslkey, sslrootcert, sslnegotiation) ; DATABASE_URL refuse toute clé TLS de query (y compris sslmode=verify-full) ; nouvelle variable DATABASE_SSL_CA_FILE optionnelle, refine lisible + PEM ; superRefine : CA exige DATABASE_URL et DATABASE_SSL=true ; exposition config.databaseSslCaFile. src/db.ts : readCaPem charge et valide le PEM (échec bloquant, message sans contenu), poolOptions construit ssl = { rejectUnauthorized: true, ca? } ; gardes fail-closed dupliquées (CA sans URL / sans TLS actif). rejectUnauthorized reste toujours true ; TRUST_PROXY, PgScanStore et les routes non modifies. Tests : tests/config.test.ts (+3 helper asserts, +5 cas URL interdits, +6 cas DATABASE_SSL_CA_FILE avec fixtures PEM temporaires factices) ; tests/runtime-config.test.ts (+7 asserts : ssl.ca transmis au Pool, absence de ca sans variable, échecs explicites CA sans TLS / sans URL / fichier illisible). Documentation : .env.example (DATABASE_SSL_CA_FILE commente, liste des paramètres interdits) et README (ligne DATABASE_SSL_CA_FILE + paragraphe explicatif). Aucun Docker, aucune commande SQL, aucune connexion a la base de C ; aucun staging/commit/push.
- **Fichiers :** src/config.ts, src/db.ts, tests/config.test.ts, tests/runtime-config.test.ts, .env.example, README.md, docs/journal-etapes.md, docs/journal-ia.md, preuves/07-trust-proxy-tls/*ca*.log.
- **Vérifications :** tests cibles config + runtime-config verts ; suite unitaire complète verte ; lint et build verts (journaux preuves/07-trust-proxy-tls/). Captures prévues : images/07-trust-proxy-tls/05-tests-ca-apres.png, 06-suite-complete-apres.png, 07-lint-apres.png, 08-build-apres.png.
- **Validation :** en attente.

### Étape 07c - Validation X.509 reelle de DATABASE_SSL_CA_FILE (2026-12-20)
- **Objectif :** refuser au demarrage un fichier portant les marqueurs -----BEGIN/END CERTIFICATE----- sans etre un certificat X.509 valide (ecart de la revue precedente : la validation etait uniquement lexicale).
- **Travaux :** nouveau src/pem-ca.ts : pemCertificateBlocks extrait les blocs complets, isValidPemCertificateBundle exige au moins un bloc et parse chaque bloc avec node:crypto X509Certificate (Base64 + structure DER reelles) ; bundle multi-certificats accepte, tout bloc invalide refuse. src/config.ts : isPemCertificateFile delegue a isValidPemCertificateBundle (messages Zod generiques inchanges). src/db.ts : readCaPem remplace le controle de marqueur par le meme parse strict, message d'erreur generique conserve (contenu jamais affiche). Tests : fixtures reelles construites depuis tls.rootCertificates (certificats racines publics de Node : reels, parsables, non secrets) ; ajout des cas fichier vide, faux PEM marqueurs-presents-corps-invalide (config + fabrique Pool), acceptance de bundle multi-certificats, et tests directs du module pem-ca (vide, sans bloc, corps invalide, certificat unique, bundle de deux avec decompte des blocs). Aucune autre fonctionnalite modifiee : TRUST_PROXY, DATABASE_URL (regles existantes conservees), routes, PgScanStore, Docker/SQL, permissions et base partagee non touches ; aucune garde PGSSLMODE ajoutee ; aucun staging/commit/push. Documentation : ligne README et bloc .env.example mis a jour sur la semantique X.509.
- **Fichiers :** src/pem-ca.ts (nouveau), src/config.ts, src/db.ts, tests/config.test.ts, tests/runtime-config.test.ts, README.md, .env.example, docs/journal-etapes.md, docs/journal-ia.md, preuves/07-trust-proxy-tls/x509-*.log.
- **Vérifications :** tests cibles config + runtime-config verts ; lint et build verts (journaux preuves/07-trust-proxy-tls/). Captures prévues : images/07-trust-proxy-tls/09-tests-x509-apres.png, 10-lint-apres.png, 11-build-apres.png.
- **Validation :** en attente.

### Étape 08 - Finalisation Rôle B : CI intégration, Semgrep --test, docs sécurité (2026-12-21)
- **Objectif :** terminer les tâches Rôle B réalisables sans opération Git : étape Semgrep `--test`, job CI tests d'intégration, documentation clé QR / sécurité API / Gitleaks / perf pipeline, specs des démos vuln.
- **Travaux :** `.github/workflows/sast.yml` : ajout de `semgrep --test rules/` après checkout (identique au stash cfce31e, stash préservé). `.github/workflows/ci.yml` : nouveau job `tests-integration` (npm ci + npm run test:integration ; conteneur cowork-test-pg éphémère via globalSetup Jest). `.gitleaksignore` : une empreinte ciblée pour le JWT de démo expiré `sqli-before.txt` (commit 9b289ab, ancêtre de la PR #42). Docs créés : `docs/securite/qr-signing-key.md`, `api-role-b.md`, `gitleaks-jwt.md`, `pipeline-perf.md`, `vuln-demos.md` (ces fichiers sont ignorés par `.git/info/exclude` local — décision de suivi Git en attente).
- **Vérifications :** `semgrep --test rules/` via Docker : 2/2 tests passent (exit 0). `npm run test:integration` : 5/5 réussis, conteneur démarré puis supprimé. `npm test` : 189 passés / 5 skipped / 0 échec. Lint et build verts. `git diff --check` propre. Gitleaks `detect --log-opts=HEAD` : 0 fuite (exit 0) grâce à l'empreinte ciblée ; scan complet des refs signale aussi le JWT de `vuln/step3` (non ancêtre de la PR #42).
- **Constats :** PR #10 fusionnée dans main (4ad811b) ; chore/deps-audit mis à jour (dcf9147) ; Dependabot a ouvert des PR. Le JWT `sqli-before.txt` est dans l'historique de `integration/role-b-main` → secrets-scan CI rouge sans `.gitleaksignore` (décision Mohamed requise pour commit). Incohérence `/spaces` public vs OpenAPI bearerAuth/401 toujours ouverte (décision Mohamed).
- **Validation :** en attente — modifications non commitées, en attente d'accord Git explicite.

### Étape 09 - Auth sur PostgreSQL + correctif Docker better-sqlite3 (2026-12-26)
- **Objectif :** faire de PostgreSQL la source unique des utilisateurs en production (accord d'équipe), sortir SQLite du chemin de démarrage, corriger le crash better-sqlite3 de l'image Docker.
- **Travaux :** nouveau contrat `src/repositories/users.ts` (UsersRepository, UserAccount, EmailExistsError) ; `PgUsersRepository` l'implémente (findById/findByEmail/create, erreurs 22P02/23505) ; nouvel adaptateur `SqliteUsersRepository` pour tests/dev ; `requireAuth.ts` devient `createRequireAuth(users)` async (lookup rôle en base, panne store = 500 pas 401) ; `routes/auth.ts` devient `createAuthRouter({users, requireAuth})` (register/login/me/logout sur repository, bcryptjs conservé, name ignoré car absent du schéma PG) ; `app.ts` accepte `deps.authRouter` ; `auth-default.ts` charge SQLite par require() différé (jamais en prod) ; `server.ts` injecte le stack PG quand DATABASE_URL existe et requireAuth/requireManager sur les routes B ; `better-sqlite3` passe en devDependency ; Dockerfile : `RUN npm rebuild better-sqlite3` (prebuild node-v127-linuxmusl, sans toolchain). Nouveau `tests/integration/auth-pg.test.ts` : parcours réel sur PG16.
- **Fichiers :** src/repositories/{users,sqlite-users,pg-users}.ts, src/middleware/requireAuth.ts, src/routes/auth.ts, src/auth-default.ts, src/app.ts, src/server.ts, src/db.ts (inchangé, tests/dev), package.json, package-lock.json, Dockerfile, tests/auth.test.ts, tests/integration/auth-pg.test.ts.
- **Vérifications :** lint 0 erreur, build OK, npm test 258/258, test:integration 40/40 (PG16 réel). Docker : image cowork-final buildée, boot NODE_ENV=production + DATABASE_URL → health 200 sous USER node ; E2E curl réel : register→login→me→booking (userId=UUID PG, FK OK)→QR 402 pending→paid→QR token→verify valid→rejeu already_used→CSRF 403 sans session. Image finale sans better-sqlite3 (prune dev).
- **Limites connues :** colonne `name` absente du schéma PG (retournée omise, décision Mohamed) ; hash bcryptjs conservé (commentaire schéma mentionne Argon2, TEXT opaque) ; paiements/webhook non câblés (schéma PG payments incomplet + provider à trancher) ; sans DATABASE_URL en dev, /auth utilise SQLite mais routes B restent fail-closed ; seed test@cowork.ma ne s'exécute plus qu'en tests (db.ts non importé en prod).
- **Validation :** en attente — commits locaux d1a4bdf + df7d6be non poussés.
