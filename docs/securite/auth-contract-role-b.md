# Contrat d'interface Auth (Role A) ↔ API (Role B)

> Document de coordination — **pas un contrat validé**. Il formalise ce que le
> code réel attend et produit aujourd'hui sur les branches concernées, et liste
> les points ouverts à trancher avec Mohamed (Role A).
>
> Références vérifiées :
> - Role B : `integration/role-b-main` @ `ed6a62e`
> - Role A : `feat/auth` @ `3907dcf` (PR #67, non fusionnée)

## 1. Objet et périmètre

Décrire précisément l'interface entre les middlewares d'authentification du
Role A et les routes Booking/QR du Role B, afin que l'intégration dans
`src/server.ts` soit une simple injection — sans modifier les routes.

Hors périmètre : implémentation JWT, register/login, Stripe (PR #12), et la
décision du store utilisateur (voir §6).

## 2. Signatures attendues (Role B)

Défini dans `src/routes/bookings.ts` et `src/app.ts` :

```ts
export type RequireAuth = RequestHandler;
// Contract : répondre 401, ou appeler next() après avoir posé req.userId.

// AppDependencies (src/app.ts) :
interface AppDependencies {
  requireAuth?: RequestHandler;    // authentifie, pose req.userId
  requireManager?: RequestHandler; // autorise le rôle manager, sinon 403
  // ... repositories, logger, rate limits
}
```

### `requireAuth` — comportement exigé

| Aspect | Contrat Role B |
|---|---|
| Succès | `next()` après avoir posé `req.userId` = **UUID valide** |
| Échec | réponse **401** `{ error: { code, message } }` (ne pas appeler `next()`) |
| Format `req.userId` | UUID — validé par `z.uuid()` dans `currentUserId()` ; toute autre valeur → 401 |

### `requireManager` — comportement exigé

| Aspect | Contrat Role B |
|---|---|
| Succès | `next()` (utilisateur authentifié **et** rôle manager) |
| Échec | réponse **403** `{ error: { code: "forbidden", message } }` |
| Ordre | toujours exécuté **après** `requireAuth` sur `/qr/verify` |

### `req.userRole` — informatif

Role B ne lit pas `req.userRole` : le contrôle manager est entièrement
délégué à `requireManager`. Le Role A peut poser `req.userRole`
(`"user" | "manager"`) à titre indicatif — aucune route B ne s'en sert.

## 3. Implémentation de référence observée (Role A)

Sur `feat/auth` @ `3907dcf` (à revalider après ses corrections) :

```ts
// src/middleware/requireAuth.ts
// - lit le cookie cowork_session (JWT HS256, config.jwtSecret)
// - jwt.verify + vérification expiry
// - revérifie le rôle en base (users.role fait foi sur les claims JWT)
// - pose req.userId = sub ; req.userRole = user.role

// src/middleware/requireRole.ts
export function requireRole(...allowedRoles: AuthRole[]) {
  // 401 missing_token si userId/userRole absents
  // 403 forbidden si rôle non autorisé
}
// requireManager = requireRole("manager")
```

Codes d'erreur émis par A : `missing_token`, `invalid_token`, `forbidden` —
même shape `{ error: { code, message } }` que `AppError` de B → compatible
avec `errorHandler` de B sans adaptation.

## 4. Compatibilité des erreurs 401/403

| Cas | Role A émet | Role B attend | Compatible |
|---|---|---|---|
| Pas de session | 401 `missing_token` | 401 `unauthorized` (fallback) | ✅ shape identique, code interne libre |
| Jeton invalide/expiré | 401 `invalid_token` | 401 | ✅ |
| `req.userId` non-UUID | — | 401 `unauthorized` | ⚠️ **exige que `sub` = UUID** (voir §6) |
| Non-manager sur `/qr/verify` | 403 `forbidden` via `requireRole` | 403 `forbidden` (fallback `managerForbidden`) | ✅ |

**Fail-closed** : sans injection, `createApp()` utilise les fallbacks →
401 sur toutes les routes booking/QR et 403 sur `/qr/verify`. Prouvé par
`tests/integration/auth-booking-pg.test.ts` (PR #71) sur les vrais
repositories PostgreSQL.

## 5. Ordre d'exécution des middlewares

Ordre actuel Role B (`src/app.ts`) :

```
requestLogger → metricsMiddleware → helmet → cors → express.json
→ rateLimit global → /health → /metrics → /spaces → /bookings → /qr → notFound → errorHandler
```

Ordre observé Role A (`feat/auth`) :

```
trust proxy → requestLogger → metrics → helmet → cors(credentials)
→ express.json → cookieParser → requireCsrf → rateLimit → routers
```

### Points d'intégration à respecter

1. **`cookieParser()` avant `requireAuth`** — sinon `req.cookies` vide → 401.
2. **`requireCsrf` (A) après `cookieParser` et avant les routers** — l'ordre
   réel de A est `express.json → cookieParser → requireCsrf → rateLimit →
   routers` (conforme à la proposition §11.3). Vérifié dans
   `requireCsrf.ts` : GET/HEAD/OPTIONS exemptés (`CSRF_SAFE_METHODS`),
   cookie `cowork_csrf` (lisible JS) vs en-tête `X-CSRF-Token`, comparaison
   `timingSafeEqual`.
3. **`express.json` reste nécessaire** pour les bodies Zod des routes B.
4. **`requestLogger`/`metricsMiddleware` en premier** — conserver l'ordre B
   pour que les 401/403 soient journalisées et comptées.
5. **`trust proxy`** : B le fixe via `config.trustProxy` ; A le fixait aussi —
   une seule affectation, valeur de `config`.

### Exemple indicatif d'injection (`src/server.ts`)

```ts
import { requireAuth } from "./middleware/requireAuth";      // Role A
import { requireRole } from "./middleware/requireRole";      // Role A

const app = createApp({
  scanStore, bookings, spaces, logger,
  requireAuth,
  requireManager: requireRole("manager"),
});
```

Tant que ce câblage n'est pas fait, l'API reste fail-closed (401/403) —
comportement sain, pas une régression.

## 6. Différences SQLite / PostgreSQL — point ouvert majeur

| | Role A (feat/auth) | Role B (role-b-main) |
|---|---|---|
| Store users | **SQLite** `cowork.sqlite` (`better-sqlite3`) | **PostgreSQL** `users(id)` avec FK depuis `bookings`, `qr_scans`, `payments`, `refresh_tokens` |
| `req.userId` | `sub` du JWT = `users.id` SQLite | exigé **UUID** (`z.uuid()`) |

**Conséquence** : un register via `/auth/register` ne crée l'utilisateur
qu'en SQLite → `INSERT bookings` viole la FK `user_id` → erreur 23503 → 500.

**Recommandation B** (à trancher par Mohamed) : store utilisateur unique
sur **PostgreSQL** — la table `users` existe déjà dans
`db/init/01-schema.sql`, les FK sont en place, et les fixtures de test
utilisent des UUID.

## 7. Cookie `cowork_session` vs `bearerAuth` — incohérence de spec

- **Réalité A** : authentification par **cookie** httpOnly + secure +
  sameSite=strict (`SESSION_COOKIE_OPTIONS` dans `requireAuth.ts`).
- **Spec B** : `openapi.yaml` déclare `bearerAuth: []` globalement et
  `security: []` sur `/auth/*`.

**À aligner** : soit documenter le cookie dans openapi (securityScheme
`cookieAuth` ou `apiKey` in cookie), soit faire émettre aussi un Bearer.
Décision côté A ; B mettra openapi à jour après accord.

## 8. CSRF

Role A applique `requireCsrf` **globalement** (cookie→en-tête
`X-CSRF-Token`, GET/HEAD/OPTIONS exemptés). Role B n'a pas de CSRF
(protège par JWT à venir / pas de session cookie aujourd'hui).

**Point d'attention** : une fois le cookie `cowork_session` actif,
`requireCsrf` devient **obligatoire** sur toutes les mutations — y
compris `POST /bookings` et `POST /qr/verify`. Les clients (mobile D,
tests) devront envoyer `X-CSRF-Token`. À documenter dans openapi.

## 9. Responsabilités

| Sujet | Role A | Role B |
|---|---|---|
| JWT, cookie session, CSRF, register/login/refresh | ✅ | — |
| `requireAuth`, `requireRole`/`requireManager` | ✅ | — |
| Store users (SQLite→PG ?) | ✅ décision | ⚠️ consommateurs FK |
| Injection dans `server.ts` | ✅ fournit middlewares | ✅ fournit points d'injection |
| Routes bookings/QR, repositories PG, QR signé, anti-replay | — | ✅ |
| openapi `/auth/*` | fournit spec réelle | ✅ aligne après intégration |
| Tests E2E Auth→Booking→Payment→QR | ✅ parcours auth+stripe | ✅ parcours booking+qr |

## 10. Tests disponibles et tests restants

### Déjà prouvé (PR #71, `tests/integration/auth-booking-pg.test.ts`)

Sur vrais repositories PostgreSQL, avec stubs `requireAuth`/`requireManager`
(injection via `AppDependencies`, aucun code prod modifié) :

- 401 fail-closed sans `requireAuth`, aucune écriture en base ;
- 403 `forbidden` du `requireManager` sans consommation du jeton QR ;
- scan manager 200 + rejeu `already_used` ;
- `req.userId` non-UUID → 401.

**Limite honnête** : ces stubs simulent l'interface — ils ne testent ni
JWT, ni cookie, ni CSRF, ni la base SQLite/PG des utilisateurs.

### À faire après intégration réelle (PR A+B+C)

- register → login → cookie `cowork_session` → `GET /bookings` 200 ;
- requête sans cookie → 401 `missing_token` ; cookie expiré → 401 ;
- mutation sans `X-CSRF-Token` → refus CSRF ; avec token → OK ;
- refresh token à usage unique ;
- booking avec `userId` = UUID PG existant → 201 (FK satisfaite) ;
- utilisateur SQLite-seul → comportement FK documenté ;
- `/qr/verify` : user → 403, manager → 200, anti-replay ;
- parcours complet : auth → booking → Stripe webhook `markPaid` → QR → scan.

## 11. Questions ouvertes pour Mohamed

1. Les `users.id` seront-ils des **UUID** partout (requis par `z.uuid()` B) ?
2. Store utilisateur cible : **PostgreSQL** confirmé ? (recommandation B)
3. Ordre exact `cookieParser` / `requireCsrf` / `express.json` dans `app.ts`
   fusionnée — proposition B : json → cookieParser → requireCsrf → routers.
4. `requireManager` = `requireRole("manager")` convient pour `/qr/verify` ?
5. Transport : cookie seul, ou Bearer aussi ? → impact openapi.
6. Sort de `/spaces` : protégées par `requireAuth` ou publiques ?
   (point déjà ouvert dans `api-role-b.md` §5)
7. `feat/auth` sera-t-il rebasé sur `main` post-#42 (sa base est
   aujourd'hui antérieure aux repositories PG) ?

---

*Document rédigé par Role B à partir du code réel des deux branches.
Aucune section ne constitue un accord de Mohamed ; les points §6-§11
attendent sa validation.*
