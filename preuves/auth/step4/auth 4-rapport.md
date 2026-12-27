# Étape 4 — Contrôle d’accès RBAC et élévation de privilèges

**Dépôt :** `cowork-devsecops`  
**Branche :** `feat/auth`  
**Date :** 24 décembre 2026  
**Vecteur :** OWASP A01:2021 — Broken Access Control  
**Périmètre :** inscription, identité de session, rôle serveur, garde RBAC, React, Jest/Supertest et contrôles DevSecOps.

> [!info] Résumé
> Le serveur refuse les propriétés de privilège à l’inscription et force le rôle `user` lors de la création SQLite. `requireAuth` vérifie toujours la signature HS256 et relit ensuite le rôle actuel du compte en base. Le nouveau `requireRole` contrôle l’accès serveur avec 401 ou 403. Les tests complets passent (6 suites, 48 tests), les builds API et web réussissent, et Gitleaks ne trouve aucune fuite après expurgation d’un JWT brut présent dans une preuve Step 3.

---

## Point 1 — Workflow Git : travail isolé sur `feat/auth`

Le diagnostic et les remédiations RBAC sont réalisés sur `feat/auth`. Aucune branche `vuln/*`, `main` ou `develop` n’a été modifiée. L’état Git observé montre des fichiers Step 1 à 3 déjà staged ou non suivis en plus des changements Step 4; le working tree n’était donc pas propre au début de cette rédaction.

```bash
git status -sb
git log -n 10 --oneline
```

**État observé :** branche `feat/auth...origin/feat/auth`, sans avance locale indiquée. Le dernier commit affiché est `02e68af Troisième étaps remédiation dans la branche feat/auth`.

> [!warning] Commit et CI
> Aucun commit, push ou statut de run CI n’est documenté ici. Les règles `AGENTS.md` interdisent commit et push. Les workflows `ci.yml` et `sast.yml` se déclenchent sur `pull_request` et sur push vers `main`; un push direct vers `feat/auth` ne suffit pas à déclencher ces workflows.

## Point 2 — Diagnostic du contrôle d’accès et vecteurs vulnérables

### A. Payload d’inscription avec privilèges

Un client peut tenter d’ajouter un rôle ou des propriétés d’administration dans le JSON. Le contrat réel ne permet que `email`, `password` et `name`. `registerSchema` est déjà un `z.strictObject`, et `POST /auth/register` ne lit pas le rôle fourni par le client.

### B. Rôle falsifié dans le navigateur ou les requêtes

Un état React, une entrée `localStorage`, `X-Role: admin`, `X-User-Role: admin` ou `role=admin` dans l’URL ne constitue pas une identité fiable. `web/src/App.tsx` affiche le rôle reçu de `/auth/me`; aucune valeur de rôle de `localStorage` ou `sessionStorage` n’est utilisée comme autorité.

### C. JWT valide cryptographiquement, mais rôle périmé

Avant la remédiation Step 4, `requireAuth` vérifiait le cookie de session, la signature et le type du claim `role`, puis recopiait ce claim dans `req.userRole`. Un rôle ancien dans le JWT aurait ainsi pu diverger du rôle courant en SQLite. Aucun middleware `requireRole` réutilisable n’était présent.

### D. Défenses déjà en place et conservées

- `src/schemas/auth.ts` rejette les champs inconnus à l’inscription.
- `src/routes/auth.ts` définit `role: "user"` côté serveur et exécute un INSERT SQLite paramétré.
- `requireAuth` impose l’algorithme `HS256`, vérifie le JWT avec `config.jwtSecret` et exige un `sub` ainsi qu’un rôle reconnu.
- Les paramètres de cookie existants (`HttpOnly`, `Secure`, `SameSite=Strict`, `path: /`) et les routes d’authentification restent en place.
- Le schéma SQLite n’accepte que `user` et `manager`; dans ce dépôt, le rôle privilégié de démonstration est `manager`, pas `admin`.

## Point 3 — Lancement et simulation des attaques

### A. Compte de test et essai de rôle injecté

Les tests Jest/Supertest couvrent les propriétés de privilège à l’inscription. Les valeurs d’adresse des tests sont jetables et ne sont pas conservées dans les preuves.

```json
{
  "email": "<adresse de test>",
  "password": "<mot de passe de test>",
  "role": "admin"
}
```

**Résultat mesuré :** HTTP 400 `validation_error`; aucune ligne n’est créée pour le compte rejeté. Les variantes `isAdmin: true` et `permissions: ["*"]` sont également rejetées. Une inscription autorisée retourne 201 et la lecture SQLite confirme `role=user`.

### B. Falsification côté client et identité retournée

Le scénario navigateur réel a créé un compte jetable, ouvert l’application Vite, écrit `role=admin` dans `localStorage`, rechargé la page puis interrogé `/auth/me`. Le stockage local contenait bien `admin`, tandis que la réponse API et l’interface affichaient `user`.

![[rbac-step4-02-front-role-tampering.png]]

### C. Falsification d’en-têtes, query et body

Le test envoie `X-Role: admin`, `X-User-Role: admin`, `role=admin` en query et `role: "admin"` dans le body avec un cookie de session valide. `GET /auth/me` répond 200 et retourne `role=user`, lu depuis SQLite.

### D. Session absente, incorrecte ou expirée

`GET /auth/me` retourne 401 sans cookie, avec un cookie malformé, signé avec une autre clé ou expiré. Un JWT portant un claim `manager` ne donne pas l’accès manager lorsque SQLite indique `user` : la route protégée répond 403 `forbidden`.

![[rbac-step4-01-register-admin-blocked.png]]

Les cookies de session restent `Secure`. La preuve d’intégration utilise Supertest avec l’en-tête Cookie explicite. Selon le client et le contexte HTTP localhost, `curl` peut ne pas renvoyer automatiquement un cookie `Secure`; il ne faut pas abaisser l’attribut `secure: true` pour contourner cette différence.

## Point 4 — Détection DevSecOps et preuves

### A. Règle Semgrep Step 4

La règle locale `.semgrep/step4-rbac-access-control.yml` détecte les usages directs du rôle reçu par la requête, le stockage RBAC dans le navigateur et les comparaisons de rôle non strictes. La CLI Semgrep n’était pas installée lors des vérifications; le scan local n’a donc pas été exécuté et aucun résultat vert Semgrep n’est revendiqué.

### B. Contrat OpenAPI

`openapi.yaml` déclare `additionalProperties: false` sur `RegisterRequest`, conformément au schéma Zod strict. Les valeurs documentées du rôle restent `user` et `manager`.

### C. Captures déjà présentes

Les quatre PNG existent dans `preuves/auth/step4/screenshots/` et ont aussi été copiés dans `/home/mohamed/Documents/Job prep/` sous les noms indiqués :

| Preuve                                                       | Fichier dans le coffre Obsidian            | Contenu                                                 |
| ------------------------------------------------------------ | ------------------------------------------ | ------------------------------------------------------- |
| Inscription privilégiée, rôle falsifié et absence de session | `rbac-step4-01-register-admin-blocked.png` | HTTP 400, rôle effectif `user`, HTTP 401                |
| Falsification du rôle dans le front réel                     | `rbac-step4-02-front-role-tampering.png`   | `localStorage=admin`, `/auth/me=user`, interface `user` |
| Jest et builds                                               | `rbac-step4-03-jest-supertest-green.png`   | 48 tests, lint et builds réussis                        |
| Contrôles statiques et secrets                               | `rbac-step4-04-static-checks-sast.png`     | Semgrep indisponible; Gitleaks propre                   |

![[rbac-step4-03-jest-supertest-green.png]]

![[rbac-step4-04-static-checks-sast.png]]

### D. Preuve texte

La preuve complète expurgée se trouve dans [`rbac-after.txt`](rbac-after.txt). Aucun JWT brut n’y est présent.

```text
POST /auth/register avec role=admin
HTTP 400 validation_error; aucune ligne créée.

Inscription normale puis GET /auth/me avec X-Role: admin
HTTP 201; puis HTTP 200 avec role=user.

GET /auth/me sans cookie ou avec cookie forgé
HTTP 401.

GET /admin avec SQLite role=user et claim JWT manager
HTTP 403 forbidden.

GET /admin avec SQLite role=manager
HTTP 200.
```

## Point 5 — Correction finale de l’élévation de privilèges

### Les quatre barrières mises en place

1. **Validation stricte :** Zod v4 `z.strictObject` rejette explicitement `role`, `isAdmin`, `permissions` et tout autre champ inconnu.
2. **Attribution DB :** le serveur fixe `role: "user"`; la requête SQLite paramétrée n’utilise pas le payload pour ce champ.
3. **Authentification et source de vérité :** `requireAuth` valide HS256 et le JWT avec `config.jwtSecret`, puis vérifie l’existence du compte et recharge son rôle réel depuis SQLite.
4. **Autorisation serveur :** `requireRole(...allowedRoles)` retourne 401 si l’identité manque, 403 si le rôle est insuffisant, et passe au handler si le rôle SQLite est autorisé.

### A. Fichiers corrigés ou confirmés

#### `src/middleware/requireAuth.ts`

Le rôle du JWT reste validé comme partie de la structure du token, mais le middleware attache à la requête le rôle actuel lu depuis SQLite :

```ts
const user = db
  .prepare("SELECT role FROM users WHERE id = ?")
  .get(sub) as { role: unknown } | undefined;

if (!user || !isAuthRole(user.role)) {
  next(new AppError(401, "invalid_token", "Session invalide ou expirée"));
  return;
}

req.userId = sub;
req.userRole = user.role;
```

#### `src/middleware/requireRole.ts`

```ts
if (!req.userId || !req.userRole) {
  next(new AppError(401, "missing_token", "Session manquante"));
  return;
}

if (!allowedRoles.includes(req.userRole)) {
  next(new AppError(403, "forbidden", "Accès interdit"));
  return;
}
```

#### Inscription, OpenAPI et front

`src/routes/auth.ts` force toujours `user`; `openapi.yaml` interdit les propriétés supplémentaires sur `RegisterRequest`. `web/src/App.tsx` affiche `user.role` issu de `/auth/me`. Le rôle dans le navigateur ne remplace pas le contrôle côté serveur.

### B. Retest des attaques et vérification navigateur

Les tests ont aussi promu directement un compte de test en `manager` dans SQLite. Le handler protégé a répondu 200 pour ce compte; l’API publique d’inscription n’a aucun moyen de créer un `manager`. L’absence de cookie a produit 401 et un rôle insuffisant 403.

### C. Tests, builds et scan de secrets

| Vérification | Résultat réel |
|---|---|
| `npm run lint` | Réussi, 0 erreur; 2 avertissements ESLint `security/detect-object-injection` |
| `npm run build` | Réussi |
| `timeout 30 npm test` | Réussi : 6 suites, 48 tests |
| `npm --prefix web run build` | Réussi |
| `timeout 60 semgrep --config .semgrep src/ web/src/` | Non exécuté : CLI Semgrep indisponible |
| `gitleaks dir --redact .` | Aucun leak après expurgation |
| `gitleaks git --staged --redact -v .` | Aucun leak |

Le premier scan Gitleaks avait trouvé un JWT brut dans `preuves/auth/step3/cookie-after.txt`. Cette preuve a été expurgée avec `<REDACTED_JWT>`; le dernier scan du dossier et de l’index staged ne trouve aucune fuite. Aucun secret, cookie brut ou JWT n’est inclus dans ce rapport.

### D. Commit, push et état CI

Aucun commit ni push n’a été exécuté. L’index contenait déjà des changements Step 1 à 3 et les fichiers Step 4 sont staged; le working tree contient également des preuves Step 3 non suivies. Le dernier commit demeure `02e68af`.

Les workflows `.github/workflows/ci.yml` et `.github/workflows/sast.yml` écoutent `pull_request` et les pushes vers `main`. Aucun run CI Step 4 n’est connu, car aucun commit/push/PR n’a été réalisé dans ce travail.

[CAPTURE À AJOUTER : page des checks GitHub de la PR `feat/auth` vers `main`, après ouverture de la PR et exécution effective des workflows.]

> [!success] Bilan
> L’inscription ne peut pas attribuer de privilège, le rôle effectif provient de SQLite, et les routes peuvent appliquer un contrôle RBAC serveur réutilisable. Les preuves Jest/Supertest et le parcours navigateur confirment le refus des tentatives testées. Les builds et Gitleaks sont verts; Semgrep et la CI GitHub restent à exécuter dans leur environnement respectif.
