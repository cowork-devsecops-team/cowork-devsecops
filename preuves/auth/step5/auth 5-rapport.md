# Étape 5 — Force brute et observabilité

**Dépôt :** `cowork-devsecops`  
**Branche :** `feat/auth`  
**Date :** 24 décembre 2026  
**Vecteurs :** OWASP A07:2021 — Identification and Authentication Failures; OWASP A09:2021 — Security Logging and Monitoring Failures  
**Périmètre :** `POST /auth/login`, limitation de débit, audit JSON, Loki/Grafana, Semgrep, tests Jest/Supertest et preuves locales.

> [!info] Résumé
> Avant correction, 25 tentatives locales ont reçu `401`, sans `Retry-After`, sans en-tête `RateLimit-*` et sans événement d’audit `AUTH_FAILED`. Après correction, une instance neuve a répondu `401` aux 5 premières tentatives puis `429` aux 20 suivantes, avec `Retry-After` et `RateLimit-*` sur les 20 blocages, malgré un `X-Forwarded-For` différent à chaque requête. Les logs après correction contiennent 5 `AUTH_FAILED`, 20 `AUTH_RATE_LIMITED` et un `AUTH_SUCCESS` de démonstration. Le premier run complet Jest a passé 53 tests sur 53; deux relances ultérieures ont dépassé le délai de 30 secondes sans produire de rapport, ce qui reste à vérifier avant intégration.

---

## Point 1 — Workflow Git : travail isolé sur `feat/auth`

L’étape a été réalisée sur `feat/auth`. Aucun commit, push, changement de branche ou modification de `main`, `develop` ou d’une branche `vuln/*` n’a été exécuté. L’état Git initial contenait déjà les fichiers et preuves des étapes antérieures staged ou non suivis; cet état n’est donc pas attribuable uniquement à l’étape 5.

```bash
git status -sb
git branch --show-current
git log -n 3 --oneline
```

**État observé :** `feat/auth...origin/feat/auth`; dernier commit affiché `02e68af Troisième étaps remédiation dans la branche feat/auth`.

> [!warning] Commit, push et CI
> Aucun commit ni push n’a été fait. `ci.yml` et `sast.yml` déclenchent leurs jobs sur `pull_request` et sur push vers `main`; un push direct vers `feat/auth` ne correspond pas au filtre de branche. Le prochain déclenchement adapté est une PR vers `main`. Les instructions `AGENTS.md` du dépôt interdisent commit et push dans cette session.

## Point 2 — Diagnostic du brute force et de l’absence de traçabilité

### A. Rafale de connexions avant remédiation

L’API existante acceptait une rafale de connexions sans limite de débit. Le test a été exécuté exclusivement contre `http://127.0.0.1:3000/auth/login`, avec une adresse de compte inconnue jetable et de faux mots de passe non conservés dans les preuves. Chaque tentative envoyait un `X-Forwarded-For` différent.

**Mesure avant :** 25/25 réponses `401`, 0 réponse `429`, 0 `Retry-After`, 0 en-tête `RateLimit-*`, en 4546 ms (5,50 requêtes/s). Les logs de requête existaient, mais ne contenaient aucun événement structuré `AUTH_FAILED`, ni champs d’audit `userId` et `timestamp`.

![[step5-01-bruteforce-before.png]]

![[step5-02-logs-before.png]]

### B. Risque observé

Sans limite de tentatives, un acteur peut automatiser le credential stuffing et la recherche de mots de passe. Sans événement d’audit exploitable par compte, adresse IP, statut et horodatage, l’équipe de réponse ne peut pas distinguer simplement les échecs isolés d’une rafale ni produire une alerte Loki/Grafana.

### C. Protections existantes conservées

- `/auth/login` conserve sa réponse anti-énumération : les identifiants incorrects donnent toujours `401 invalid_credentials` et `Identifiants invalides`, qu’un compte existe ou non; le dummy bcrypt compare reste utilisé.
- Les autres routes ne reçoivent pas le limiteur de connexion.
- Les cookies `cowork_session` et `cowork_csrf`, la protection CSRF, CORS strict, SQLite paramétré, RBAC et les autres barrières des étapes 1 à 4 restent inchangés.
- `trust proxy` est configuré explicitement à `false` par défaut. Aucun `X-Forwarded-For` client n’est utilisé directement comme clé.

## Point 3 — Lancement et simulation contrôlée

### A. Méthode de la preuve avant

L’API a été lancée localement avec des clés éphémères. Le contrôle de santé a répondu HTTP 200. Une rafale séquentielle de 25 POST a été exécutée contre l’adresse loopback; les corps de requête et les secrets n’ont pas été enregistrés dans les fichiers de preuve.

```bash
JWT_SECRET="$(openssl rand -hex 32)" \
QR_SIGNING_KEY="$(openssl rand -hex 32)" \
NODE_ENV=test PORT=3000 npm run dev

curl -i -s -S --max-time 5 \
  http://127.0.0.1:3000/health
```

Le tableau complet expurgé avant correction se trouve dans [`bruteforce-before.txt`](bruteforce-before.txt); l’extrait whitelisté des logs est [`logs-before.txt`](logs-before.txt). Aucun secret, mot de passe ou cookie n’y figure.

### B. Rejeu après correction

Une instance neuve a été démarrée avec `LOGIN_RATE_LIMIT_WINDOW_MS=900000`, `LOGIN_RATE_LIMIT_MAX=5` et `TRUST_PROXY=false`. La même rafale de 25 requêtes et les variations de `X-Forwarded-For` ont été rejouées.

**Mesure après :** 5 `401` puis 20 `429`; `Retry-After` est présent sur 20/20 réponses `429`, et les en-têtes standards `RateLimit-*` sont présents sur 20/20. Le journal [`bruteforce-after.txt`](bruteforce-after.txt) contient les horodatages, temps de réponse, codes, en-têtes et extraits de message sans les faux mots de passe.

![[step5-03-bruteforce-after.png]]

## Point 4 — Remédiations, audit et détection DevSecOps

### A. Configuration et limiteur

`src/config.ts` ajoute des paramètres Zod optionnels avec valeurs sûres par défaut : fenêtre de 900000 ms (15 minutes), maximum de 5 tentatives et `TRUST_PROXY=false`. `TRUST_PROXY=loopback` est une option explicite pour un déploiement derrière un proxy local configuré; la valeur par défaut n’accorde aucune confiance au proxy. `.env.example` documente ces variables, sans ajouter de secret.

`src/middleware/loginRateLimit.ts` utilise `express-rate-limit` 8 avec store mémoire, en-têtes standards et sans anciens en-têtes `X-RateLimit-*`. Le limiteur est appliqué uniquement à `POST /auth/login`. À l’atteinte du seuil, il journalise `AUTH_RATE_LIMITED` avec `userId: null`, puis renvoie `429` et `error.code=rate_limited`. `openapi.yaml` décrit le statut 429 et ses en-têtes.

> [!warning] Multi-instance
> Le store mémoire protège une seule instance et se réinitialise au redémarrage. Une production à plusieurs instances doit employer un store Redis partagé et une configuration proxy limitée aux adresses réellement approuvées.

### B. Événements d’audit JSON

`src/auditLogger.ts` émet une ligne JSON par événement avec `timestamp` ISO, `level`, `service`, `event`, `ip`, `userId`, `method`, `path`, `statusCode` et `reason`. Les événements `AUTH_FAILED`, `AUTH_SUCCESS` et `AUTH_RATE_LIMITED` sont émis par les branches correspondantes de `src/routes/auth.ts` et du limiteur.

La fonction d’audit ne reçoit que les champs autorisés; les logs n’incluent ni mot de passe, ni JWT, ni cookie, ni en-tête Authorization. Les redactions du logger existant couvrent aussi des clés sensibles. La réponse HTTP de login ne révèle jamais le `userId` ni l’existence du compte.

La preuve [`audit-logs-after.jsonl`](audit-logs-after.jsonl) est dérivée des lignes réellement émises par l’API et filtrée par liste blanche : 5 `AUTH_FAILED`, 20 `AUTH_RATE_LIMITED` et 1 `AUTH_SUCCESS` obtenu lors d’une connexion locale de démonstration. Chaque événement de limiteur conserve `userId: null`.

![[step5-04-audit-logs-json.png]]

### C. Loki, Alloy et Grafana Alerting

La configuration versionnée se trouve dans `observability/` : Loki reçoit les logs collectés par Alloy depuis `audit-logs-after.jsonl`; Grafana provisionne la source Loki, un tableau de bord minimal et deux règles d’alerte. La stack n’a pas été démarrée : les images Loki/Grafana n’étaient pas disponibles localement et aucun téléchargement volumineux n’a été lancé. La syntaxe YAML/JSON et `docker compose config` ont été validées.

Exemple de requête LogQL préparée pour compter les échecs par IP sur cinq minutes :

```text
sum by (ip) (
  count_over_time(
    {service="cowork-api"} | json | event="AUTH_FAILED" [5m]
  )
)
```

Les seuils provisionnés sont `AUTH_FAILED >= 5` par IP en cinq minutes et au moins un `AUTH_RATE_LIMITED` par IP sur la même fenêtre. Le provisioning Grafana et l’alerte n’ont donc pas été vérifiés en exécution dans l’interface.

![[step5-06-loki-grafana-alert.png]]

[CAPTURE MANUELLE OPTIONNELLE : ouvrir Grafana après `docker compose -f observability/docker-compose.yml up -d`, vérifier la règle provisionnée et capturer son état actif.] 

### D. Règle Semgrep

`.semgrep/step5-ratelimit-logging.yml` détecte des appels de log contenant des champs de requête sensibles, `trust proxy: true` et l’utilisation directe de `X-Forwarded-For` comme clé de limitation. Les fixtures temporaires `ruleid:` / `ok:` ont donné 3/3 tests Semgrep réussis. Le scan complet a exécuté 43 règles sur 21 fichiers et trouvé 0 finding.

Pendant ce contrôle, les règles Semgrep Step 4 existantes avaient des scalaires YAML non valides. `.semgrep/step4-rbac-access-control.yml` a reçu une correction de quoting minimale afin que le scan global puisse charger l’ensemble des règles; le scan final confirme leur parsing.

## Point 5 — Vérifications finales, preuves et état de livraison

### A. Résultats de test et de build

| Contrôle | Résultat observé |
|---|---|
| `npm run lint` | Réussi, 0 erreur; 2 avertissements `security/detect-object-injection` déjà présents dans `requireAuth.ts` et `requireCsrf.ts` |
| `npm run build` | Réussi |
| `timeout 30 npm test` | Un run complet : 7 suites et 53 tests réussis. Deux reruns ultérieurs ont expiré à 30 s sans rapport Jest; résultat final à confirmer avant intégration. |
| `npm --prefix web run build` | Réussi |
| Scan Semgrep complet | Réussi; 43 règles, 21 fichiers, 0 finding |
| Fixtures Semgrep Step 5 | 3/3 tests passés |
| YAML/JSON observabilité | Tous les fichiers YAML et JSON parsés avec succès |
| `docker compose ... config` | Réussi avec un mot de passe Grafana éphémère non enregistré |
| `gitleaks dir --redact preuves/auth/step5` | Réussi; `no leaks found` |
| Loki/Grafana live | Non démarrés; validation statique uniquement |

La capture des contrôles montre explicitement le run Jest vert initial et signale le timeout observé sur les reruns. Elle ne présente pas le timeout comme une réussite.

![[step5-05-jest-sast-green.png]]

### B. Inventaire des changements Step 5

| Chemin | Changement |
|---|---|
| `src/config.ts`, `src/app.ts` | Valeurs de limite et configuration `trust proxy` explicite |
| `src/auditLogger.ts`, `src/logger.ts` | Événements d’audit JSON et redactions de champs sensibles |
| `src/middleware/loginRateLimit.ts`, `src/routes/auth.ts` | Limitation sur login et événements succès/échec |
| `tests/rateLimit.test.ts`, `tests/auth.test.ts`, `tests/logger.test.ts`, `tests/setup.ts` | Tests de seuil, headers, anti-énumération, événements d’audit et isolation |
| `.env.example`, `openapi.yaml` | Variables de configuration et réponse 429 documentées |
| `.semgrep/step5-ratelimit-logging.yml` | Règles Step 5; correction YAML ciblée aussi dans la règle Step 4 existante |
| `observability/` | Compose, Loki, Alloy, datasource, dashboard et alertes Grafana |
| `preuves/auth/step5/` | Mesures avant/après, logs JSONL, résultats de contrôles et six captures PNG |
| `preuves/auth/step5/auth 5-rapport.md` | Présent rapport Obsidian |

### C. Captures PNG déposées dans le dépôt

| Fichier | Contenu |
|---|---|
| `step5-01-bruteforce-before.png` | Résultat réel avant : 25 réponses 401, sans limite |
| `step5-02-logs-before.png` | Extrait réel avant : logs requête, aucun audit `AUTH_FAILED` |
| `step5-03-bruteforce-after.png` | Mesures après : 5 réponses 401 puis 20 réponses 429 |
| `step5-04-audit-logs-json.png` | Échantillon réel des lignes JSON d’audit après correction |
| `step5-05-jest-sast-green.png` | Résultats des contrôles avec caveat sur le rerun Jest expiré |
| `step5-06-loki-grafana-alert.png` | Configuration Loki/Grafana validée statiquement |

Les images sont des PNG Chromium générés depuis les sorties locales mesurées et les fichiers de configuration; elles ne prétendent pas montrer une interface Grafana en direct. Tailles et signatures PNG vérifiées; Gitleaks ne signale aucune fuite dans `preuves/auth/step5/`.

### D. Hygiène, nettoyage et prochaines commandes

Le serveur temporaire et les processus lancés pour les preuves ont été arrêtés. Les clés étaient éphémères. Aucun cookie ou JWT n’est inclus dans les preuves. `gitleaks` ne trouve aucune fuite dans le dossier Step 5.

Copie interactive du rapport vers le coffre Obsidian et des images vers son dossier d’images :

```bash
cp -i "preuves/auth/step5/auth 5-rapport.md" \
  "/home/mohamed/Documents/Job prep/Projet DevSecOps/auth 5-rapport.md"

cp -i preuves/auth/step5/screenshots/step5-*.png \
  "/home/mohamed/Documents/Job prep/"
```

Après revue et nouvelle confirmation du run Jest, les commandes proposées pour préparer le commit et le push sont :

```bash
git add .env.example openapi.yaml src/config.ts src/app.ts \
  src/logger.ts src/auditLogger.ts src/routes/auth.ts \
  src/middleware/loginRateLimit.ts tests/auth.test.ts \
  tests/logger.test.ts tests/setup.ts tests/rateLimit.test.ts \
  .semgrep/step4-rbac-access-control.yml \
  .semgrep/step5-ratelimit-logging.yml observability/ \
  preuves/auth/step5/

gitleaks git --staged --redact -v .
git commit -m "feat(auth): add login rate-limiting, json audit logs and loki alerting (step 5)"
git push origin feat/auth
```

Le push direct vers `feat/auth` ne déclenche pas les workflows actuels; ouvrir une PR vers `main` est nécessaire pour le déclenchement `pull_request`. Aucun statut CI Step 5 n’existe à ce stade.

> [!success] Bilan
> La rafale de connexion est maintenant limitée par IP d’après l’adresse reconnue par Express, et les échecs, succès et blocages produisent des événements JSON sûrs pour l’observabilité. La preuve locale confirme le passage de 25 réponses 401 sans audit à 5 réponses 401 puis 20 réponses 429, avec 26 événements JSON d’audit. Les builds, le scan Semgrep, les contrôles de syntaxe et Gitleaks sont verts. La validation en direct de Loki/Grafana et un rerun Jest stable restent à effectuer avant intégration.
