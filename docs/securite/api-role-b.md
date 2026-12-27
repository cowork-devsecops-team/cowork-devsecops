# Sécurité des routes API — Rôle B (Spaces, Availability, Bookings, QR)

État au commit `integration/role-b-main` (branche PR #42). Ce document sert de
référence pour la matrice de contrôle d'accès par objet et pour le rapport.

## 1. Inventaire des routes

| Méthode | Route | Auth | Contrôle d'accès par objet | Limitation de débit |
|---|---|---|---|---|
| GET | `/spaces` | **publique** (voir §5) | n/a (catalogue) | globale |
| GET | `/spaces/:spaceId/availability` | **publique** (voir §5) | n/a | globale |
| GET | `/bookings` | `requireAuth` | liste limitée à `req.userId` | globale |
| POST | `/bookings` | `requireAuth` | prix calculé serveur ; `user_id` = `req.userId` | globale + `postRateLimit` |
| GET | `/bookings/:bookingId` | `requireAuth` | **404 si non propriétaire** (IDOR) | globale |
| GET | `/bookings/:bookingId/qr` | `requireAuth` | **404 si non propriétaire** ; 402 si non payé | globale |
| POST | `/qr/verify` | `requireAuth` + `requireManager` | jeton signé + `jti` unique via `markUsed` atomique | globale + `verifyRateLimit` |

`requireAuth` / `requireManager` sont **injectés** via `AppDependencies`
(`src/routes/bookings.ts`, `src/routes/qr.ts`). En l'absence d'injection, les
routes refusent par défaut (fail-closed) — le middleware réel est la
dépendance du rôle A (Mohamed).

## 2. Règles de validation

- Corps de requête validé par des schémas **Zod `.strict()`** : tout champ
  inconnu (`additionalProperties`) est rejeté en 400.
- `price` n'est **jamais** accepté depuis le client : le serveur recalcule via
  `src/services/pricing.ts` (heure entamée = heure facturée).
- Créneaux validés par `src/services/slots.ts` ; chevauchement → **409**.
- Erreurs JSON génériques via `src/middleware/errors.ts` : jamais de stack
  trace, jamais de détail interne.

## 3. Isolation entre utilisateurs (IDOR)

- `GET /bookings/:bookingId` et `GET /bookings/:bookingId/qr` comparent le
  propriétaire de la réservation à `req.userId` ; en cas d'accès interdit la
  réponse est **404** (identique à « inexistante ») — pas de 403 qui
  révélerait l'existence de la ressource.
- `POST /bookings` ignore tout `user_id` fourni par le client.
- Tests dédiés dans `tests/` (suite bookings) : accès propriétaire → 200,
  accès non-propriétaire → 404, champ `price` injecté → ignoré/rejeté.

## 4. QR et anti-rejeu

Voir `docs/securite/qr-signing-key.md`. Points clés :

- Jeton `<b64url(JSON)>.<b64url(HMAC-SHA256)>`, comparé en temps constant.
- `POST /qr/verify` exige `requireAuth` **et** `requireManager` (401/403 sinon).
- Jeton invalide, expiré ou déjà utilisé → `200` avec `{ "valid": false,
  "reason": "..." }` (`already_used` pour le replay) ; succès →
  `{ "valid": true, "bookingId": ... }`.
- `GET /bookings/:id/qr` sur réservation non payée → **402** `payment_required`.
- Anti-rejeu persisté : `PgScanStore.markUsed` fait
  `INSERT ... ON CONFLICT (jti) DO NOTHING` — atomique, `true` uniquement à la
  première utilisation (`src/repositories/qr-scan.ts`).

## 5. Point ouvert : authentification de `/spaces`

Incohérence connue entre contrat et implémentation :

- `openapi.yaml` applique `bearerAuth` globalement et documente `401` sur
  `GET /spaces` et `GET /spaces/{id}/availability`.
- L'implémentation actuelle expose ces routes **sans** `requireAuth`, et les
  tests attendent 200 sans jeton.

Deux options (décision de Mohamed, rôle A) :

- **Option A — protéger** : injecter `requireAuth` dans `createSpacesRouter`,
  aligner les tests, OpenAPI inchangé. Conséquence : catalogue réservé aux
  utilisateurs authentifiés.
- **Option B — rendre public** : `security: []` sur ces deux routes dans
  `openapi.yaml`, retirer le `401` documenté. Conséquence : modification du
  contrat à faire relire par A et D.

Recommandation B-side : **Option A** (cohérence avec le contrat existant).

## 6. Rate limiting

- Limiteur global (`RATE_LIMIT_MAX`, défaut 100 req/min) sur toute l'API.
- `postRateLimit` dédié sur `POST /bookings`, `verifyRateLimit` sur
  `POST /qr/verify` (rafales → 429, testé).
- `app.set("trust proxy", …)` piloté par `TRUST_PROXY` (entier ≥ 0) pour
  récupérer la vraie IP derrière le proxy — coordination avec C.

## 7. Tests de sécurité associés

| Contrôle | Test | Résultat |
|---|---|---|
| IDOR 404 | `tests/` bookings | passe |
| Double réservation → 409 | `tests/` bookings | passe |
| Prix serveur | `tests/` pricing/bookings | passe |
| QR rejoué | `tests/qr*` + `tests/integration/qr-scan-pg.test.ts` | passe (5/5 intégration) — 2e scan → `valid:false, already_used` |
| QR falsifié / expiré | `tests/qr*` | passe |
| 402 non payé / 403 non-manager | `tests/` qr | passe |
| 429 rafale | `tests/` bookings/qr | passe |
| Réponses minimales (clés exactes) | `tests/` | passe |
| Config prod : clé exemple refusée, TLS interdit dans URL, etc. | `tests/config.test.ts` | passe |

## 8. Matrice OWASP (lignes Rôle B)

| Risque | Contrôle | Preuve |
|---|---|---|
| Contrôle d'accès manquant (IDOR) | 404 propriétaire-vs-inconnu | tests bookings |
| Injection | Zod `.strict()`, requêtes paramétrées (`pg`) | tests + revue |
| Abus de flux métier (double booking, replay QR) | 409 créneau, `UNIQUE(jti)` | tests + intégration PG |
| Exposition de données | réponses minimales, erreurs sans stack | tests clés exactes |
| Cryptographie faible | HMAC-SHA256, `timingSafeEqual`, clé ≥32 | `qr.ts`, `config.ts` |
