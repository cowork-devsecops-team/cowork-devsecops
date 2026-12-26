# Rapport DevSecOps — Étape 4 : contrôle d’accès RBAC

**Date :** 24 décembre 2026
**Branche :** `feat/auth`
**Dépôt :** `cowork-devsecops`
**Vecteur :** OWASP A01:2021 — Broken Access Control / élévation de privilèges.

## Résumé exécutif

L’inscription rejette les propriétés de privilège grâce à `z.strictObject`, puis crée exclusivement un rôle `user`. `requireAuth` vérifie la signature HS256 et l’existence du compte, puis relit le rôle courant depuis SQLite. Le nouveau `requireRole` produit 401 sans identité et 403 lorsque le rôle ne figure pas dans la liste autorisée. Le front affiche le rôle fourni par `/auth/me`; `web/src/` ne stocke pas de rôle dans `localStorage` ou `sessionStorage`.

## Diagnostic et remédiations

- `src/schemas/auth.ts` avait déjà un `z.strictObject` d’inscription; champs `role`, `isAdmin` et `permissions` rejetés avec 400.
- `src/routes/auth.ts` construit déjà `role: "user"` côté serveur et l’INSERT paramétré ne lit aucun rôle du corps.
- `src/middleware/requireAuth.ts` vérifiait déjà HS256, la clé configurée, les claims et les dates JWT, mais faisait confiance au claim role. Désormais le compte doit exister en SQLite et son rôle est la seule valeur attachée à la requête.
- `src/middleware/requireRole.ts` ajoute le garde réutilisable sur les routes à privilège. Le schéma actuel autorise `user` et `manager`; le rôle métier privilégié testé est `manager` (pas `admin`).
- `openapi.yaml` déclare `additionalProperties: false` pour `RegisterRequest`, cohérent avec Zod.
- `web/src/App.tsx` utilise le résultat serveur `/auth/me` et affiche `user.role`; aucune barrière de sécurité n’est déléguée au navigateur.

## Contrôles Jest + Supertest

| Scénario | Résultat |
|---|---|
| Inscription avec `role`, `isAdmin` ou `permissions` | 400, aucun compte créé |
| Inscription normale | 201, SQLite role=`user` |
| En-têtes/query/body client falsifiés | `/auth/me` retourne role=`user` |
| Cookie absent, malformé, mauvaise clé ou expiré | 401 |
| Claim `manager` mais rôle SQLite `user` | 403 par `requireRole` |
| Promotion directe SQLite vers `manager` | 200 sur route manager |
| Suite complète | 6 suites, 48 tests passés |

## Vérifications

- `npm run lint` : OK, 0 erreur; 2 avertissements préexistants `security/detect-object-injection` dans les middleware auth/CSRF.
- `npm run build` : OK.
- `timeout 30 npm test` : OK, 48/48.
- `npm --prefix web run build` : OK.
- Semgrep : CLI indisponible; les règles personnalisées sont livrées dans `.semgrep/step4-rbac-access-control.yml`, mais leur exécution locale reste à faire.
- Gitleaks : le premier scan a révélé un JWT brut déjà présent dans `preuves/auth/step3/cookie-after.txt`; il a été remplacé par `<REDACTED_JWT>`. `gitleaks dir --redact .` et `gitleaks git --staged --redact -v .` : aucun leak.
- Les notes Obsidian des étapes 3 et 4 ont été lues. La note de l’étape 3 emploie des sections descriptives et des liens d’images Markdown relatifs; les images existantes du coffre sont majoritairement nommées `Pasted image <horodatage>.png`. Cette note reste dans le dépôt faute d’écriture directe vers le coffre.

## Preuves HTTP expurgées

Le détail des mesures est dans [`rbac-after.txt`](rbac-after.txt). Les résultats clés sont 400 pour l’inscription avec rôle admin, 200 avec rôle effectif `user` malgré `X-Role: admin`, 401 sans session et 403 pour un utilisateur sur la route `manager`.

## Captures

Les quatre captures ont été réalisées avec Google Chrome headless. La seconde utilise réellement le front Vite, l’API, un compte jetable, `localStorage.role=admin`, puis une lecture de `/auth/me` : le stockage affiche `admin`, mais l’interface et l’API affichent `user`.

### API et tentative d’inscription privilégiée

![Résultats API mesurés](screenshots/rbac-01-register-admin-blocked.png)

### Falsification locale du rôle face à la source serveur

![localStorage admin et rôle effectif user](screenshots/rbac-02-front-role-tampering.png)

### Tests et builds

![Jest, lint et builds](screenshots/rbac-03-jest-supertest-green.png)

### Contrôles SAST et secrets

![Résultats Semgrep et Gitleaks](screenshots/rbac-04-static-checks-sast.png)

## CI et commit

`.github/workflows/ci.yml` et `sast.yml` déclenchent sur `pull_request` et push vers `main`, pas sur push direct vers `feat/auth`. Une PR vers `main` déclenchera les workflows PR. Aucun commit/push n’est fait car `AGENTS.md` du projet interdit explicitement `git commit` et `git push`; les changements restent dans le working tree pour revue.
