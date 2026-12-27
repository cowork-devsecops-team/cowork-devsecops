# Rapport DevSecOps — Étape 3 : sessions, cookies, CSRF et XSS

**Date :** 24 décembre 2026
**Branche :** `feat/auth`
**Dépôt :** `cowork-devsecops`
**Périmètre :** authentification React/Express, protection de session par cookie, CSRF Double-Submit, rendu XSS, compilation et contrôles de sécurité.

## Résumé exécutif

L’API et l’interface ont été remises en service pour une vérification réelle dans Chrome. Le JWT reste dans le cookie `cowork_session` avec `HttpOnly`, `Secure` et `SameSite=Strict`; il n’apparaît pas dans le JSON de login ni dans `localStorage`. Le cookie CSRF est lisible par le front, et le logout exige que son contenu corresponde à `X-CSRF-Token`.

Le navigateur automatisé a aussi vérifié un nom d’utilisateur contenant un payload XSS inoffensif : React l’affiche en texte, aucun élément `<img>` n’est créé, `window.__xss` reste indéfini et aucun dialogue JavaScript ne s’ouvre. La suite Jest passe (38/38), les builds API et web passent, et Gitleaks ne trouve aucune fuite.

## Contexte et incidents

Les notes de référence décrivent les risques de l’étape vulnérable : JWT conservé dans `localStorage`, nom affiché avec `dangerouslySetInnerHTML`, absence de CSRF et angle mort de Semgrep `p/react`. Ces problèmes historiques sont documentés ici comme contexte; le code courant inspecté ne contient aucune occurrence de `localStorage` ou `dangerouslySetInnerHTML` sous `web/src/`.

Les symptômes signalés incluaient aussi `TS2339` sur `Response.err`, `TS2339` sur `config.logLevel`, un timeout API avec `0 bytes received` et l’écran React bloqué sur « Vérification de la session... ». Au premier diagnostic de cette session, aucun processus Node n’était présent et aucun service n’écoutait sur le port 3000. Le démarrage valide les secrets obligatoires dans `src/config.ts:12-22`; sans variables d’environnement valides, le processus échoue avant l’ouverture du port. Les journaux historiques n’étant pas disponibles, la raison exacte de l’arrêt antérieur ne peut pas être déterminée au-delà de cette absence de processus.

## Diagnostic et remédiations

### API et erreurs TypeScript

- `src/config.ts:12-22` impose `QR_SIGNING_KEY` et `JWT_SECRET` d’au moins 32 caractères puis valide l’environnement avant le démarrage. `config.logLevel` est déjà exposé aux lignes 27-28 dans l’état inspecté; ce fichier n’a pas été remplacé.
- `src/app.ts:14-20` accepte maintenant `createApp({ logger })`, ce qui corrige les erreurs TS2554 des tests qui injectent un logger.
- `src/app.ts:24-28` remonte Helmet, le logger HTTP et les métriques. `src/app.ts:42-46` monte les routeurs santé, métriques et auth existants.
- `src/middleware/errors.ts:40-43` transmet l’exception originale à Pino via une extension typée de `Response`; le corps envoyé au client reste générique et ne contient pas la stack.
- L’erreur TS2339 historique `Response.err` n’était pas présente telle quelle dans le fichier inspecté. La transmission d’erreur au logger a été rétablie sans accès non typé à cette propriété.

### Session, cookies et CSRF

- `src/middleware/requireAuth.ts:20-25` fixe le cookie `cowork_session` à `httpOnly: true`, `secure: true`, `sameSite: "strict"` et `path: "/"`.
- `src/middleware/requireCsrf.ts:7-12` fixe `cowork_csrf` à `httpOnly: false`, `secure: true`, `sameSite: "strict"` et `path: "/"`. La comparaison de longueur puis `crypto.timingSafeEqual` est dans `src/middleware/requireCsrf.ts:20-25`.
- `src/routes/auth.ts:75-112` vérifie le mot de passe, signe le JWT, puis le place uniquement dans le cookie de session. Le JSON de login contient l’utilisateur public et le token CSRF, sans propriété `token`.
- `src/routes/auth.ts:115-119` protège le logout avec `requireAuth` et `requireCsrf`, puis efface les deux cookies en reprenant leurs attributs de portée.
- `src/app.ts:30-37` garde `credentials: true`, les origines explicites de `config.corsOrigins` et l’autorisation de `X-CSRF-Token`.

### Front React et XSS

- `web/src/App.tsx:12-18` borne la restauration de session avec un `AbortController` de 5 secondes; `web/src/App.tsx:37-40` nettoie le délai et termine l’état de vérification dans `finally`.
- `web/src/App.tsx:97` affiche `user.name || user.email` comme expression JSX ordinaire. React échappe les balises présentes dans le nom.
- `web/src/App.tsx:64-70` envoie `credentials: 'include'` et `X-CSRF-Token` au logout.

## Tableau des contrôles

| Étape | Contrôle | Résultat vérifié |
|---|---|---|
| 1 | Validation fail-fast avec Zod v4; secrets obligatoires de 32 caractères minimum | Présent dans `src/config.ts`; démarrage live avec secrets éphémères |
| 1 | Anti-énumération login et comparaison bcrypt factice pour un compte inconnu | Test Jest passé; réponse uniforme 401 `invalid_credentials` |
| 2 | Requêtes SQLite paramétrées et validation stricte `z.strictObject` | Tests SQLi et champs supplémentaires passés |
| 2 | Mot de passe d’inscription ≥ 12 caractères; `name` optionnel, ≤ 100 caractères | Tests Jest passés |
| 3 | JWT en cookie HttpOnly; aucun JWT dans le JSON | Chrome : login 200, `tokenFieldPresent=false` |
| 3 | Session Secure, SameSite=Strict, portée `/` | Métadonnées navigateur confirmées |
| 3 | CSRF Double-Submit et comparaison `timingSafeEqual` | Logout sans en-tête 403; avec en-tête valide 200 |
| 3 | CORS credentials et origine explicite; en-tête CSRF autorisé | Configuration inspectée et requêtes du navigateur abouties |
| 3 | Protection XSS par rendu JSX échappé | Payload visible en texte; aucun élément image ni dialogue |
| 3 | Interdiction de stockage client du JWT | `localStorage.getItem('cowork_token') === null`; aucune clé localStorage |

## Vérifications exécutées

- `npm run lint` : **OK**, 0 erreur; deux avertissements ESLint `security/detect-object-injection` restent dans `requireAuth.ts` et `requireCsrf.ts`.
- `npm run build` : **OK**, compilation TypeScript API.
- `timeout 30 npm test` : **OK**, 6 suites et 38 tests passés.
- `npm --prefix web run lint` : **OK**.
- `npm --prefix web run build` : **OK**, TypeScript et Vite.
- Recherche `dangerouslySetInnerHTML|localStorage` dans `web/src/` : **aucune occurrence**.
- `gitleaks dir --redact .` : **aucune fuite détectée**.
- Semgrep personnalisé : **non exécuté**, car la CLI Semgrep et `.semgrep/cowork-react.yml` ne sont pas disponibles. La limite signalée de `p/react` n’est donc pas présentée comme corrigée par un nouveau scan.
- Vérification HTTP live : `/health` 200; `/auth/me` sans cookie 401; login 200; `/auth/me` authentifié 200; logout sans CSRF 403; logout avec CSRF 200.

## Preuves visuelles

Ces quatre images ont été capturées réellement par Google Chrome headless à 1280×800. Les captures 03 et 04 sont des planches HTML affichées puis capturées par le navigateur. La capture 03 présente des faits mesurés par Chrome, pas une photo native du panneau F12.

### Écran de connexion après fin de la vérification de session

![Formulaire de connexion rendu après la vérification de session](screenshots/01-login-after.png)

### Payload XSS rendu comme texte inoffensif

![Nom contenant un payload affiché en texte sans exécution JavaScript](screenshots/02-xss-blocked-after.png)

### Stockage, attributs de cookies et statuts réseau mesurés

![Sorties réelles du navigateur automatisé : stockage, cookies, XSS et réponses HTTP](screenshots/03-devtools-storage-cookies-proof.png)

### Résultats des contrôles et tests

![Planche des résultats lint, build, Jest, Gitleaks et disponibilité Semgrep](screenshots/04-tests-sast-terminal.png)

Les notes externes contiennent des références Obsidian `Pasted image …`, mais les fichiers image correspondants ne sont présents ni dans `preuves/auth/` ni dans le dossier de notes accessible. Aucune image manquante n’a été recréée ou présentée comme une capture existante.

## Extrait de preuve HTTP expurgé

La preuve complète est dans [`cookie-after.txt`](cookie-after.txt). Les valeurs du JWT et du CSRF y sont remplacées; les attributs des cookies restent visibles.

```text
=== POST /auth/login (JWT masqué) ===
HTTP/1.1 200 OK
Set-Cookie: cowork_session=<REDACTED_JWT>; ...; HttpOnly; Secure; SameSite=Strict
Set-Cookie: cowork_csrf=<REDACTED_CSRF>; ...; Secure; SameSite=Strict
{"user":{"email":"test@cowork.ma",...},"csrfToken":"<REDACTED_CSRF>"}

=== GET /auth/me avec cookie explicite ===
HTTP/1.1 200 OK

=== POST /auth/logout sans CSRF ===
HTTP/1.1 403 Forbidden
{"error":{"code":"csrf_invalid","message":"Token CSRF invalide ou manquant"}}

=== POST /auth/logout avec CSRF valide ===
HTTP/1.1 200 OK
Set-Cookie: cowork_session=; ...; HttpOnly; Secure; SameSite=Strict
{"message":"Déconnecté"}
```

Le cookie `Secure` n’a pas été renvoyé automatiquement par curl sur HTTP. Pour la preuve curl `/auth/me`, le cookie a été passé explicitement; les attributs de sécurité n’ont pas été affaiblis. Chrome a ensuite confirmé le comportement sur `http://localhost`.

## Captures manuelles facultatives

- [CAPTURE MANUELLE OPTIONNELLE : F12 > Application > Cookies] pour une image native des outils développeur montrant les métadonnées et valeurs expurgées.
- Captures de l’onglet Console facultatives pour confirmer `localStorage.getItem('cowork_token') === null` et l’absence de `cowork_session` dans `document.cookie`.
