# Threat Model STRIDE — CoWork DevSecOps

> Document mis à jour le 29 décembre 2026 à partir de l'analyse directe du code réel de **`origin/main`** (`f7bb926`, après fusion des PR **#85** mobile, **#86** paiements Hyperswitch PostgreSQL, **#87** ZAP authentifié, **#89** `node-forge 1.5.0` et **#74** SPA web avec `HyperswitchCheckout` câblé). Chaque menace est confrontée aux mitigations **réellement présentes dans le code** (`fichier:ligne`). Aucun secret, mot de passe, cookie ni jeton JWT brut ne figure dans ce document.

## 1. Périmètre, acteurs et architecture réelle

### Acteurs

| Acteur | Niveau de confiance | Objectif |
|---|---|---|
| Visiteur anonyme | Non authentifié | Consulter espaces/disponibilités, créer un compte, se connecter |
| Utilisateur (`role: "user"`) | Authentifié (JWT en cookie) | Réserver, payer (sandbox Hyperswitch), obtenir son QR Code |
| Gestionnaire (`role: "manager"`) | Authentifié + rôle vérifié en base | Vérifier les QR Codes à l'entrée (`POST /qr/verify`) |
| Prometheus / scraper | Token Bearer (`METRICS_TOKEN`) | Lire `GET /metrics` |
| Prestataire de paiement (Hyperswitch) | Signature webhook HMAC-SHA512 | Notifier le statut final d'un paiement (`POST /payments/webhook`) |
| Attaquant externe | Non authentifié / malveillant | Toute menace STRIDE ou risque transactionnel ci-dessous |

### Flux de données (surface réelle sur `origin/main` — `f7bb926`)

```
Navigateur (React SPA, web/) / Application Mobile (mobile/)
   │  HTTPS, cookies httpOnly (session) + X-CSRF-Token sur mutations
   │  Iframe SDK web Hyperswitch (HyperLoader.js, port 9050 en local, zéro PAN/CVV vers CoWork)
   ▼
Express 5 API (src/app.ts)
   requestLogger → metrics → helmet (CSP stricte sdkOriginSet) → CORS (origines explicites)
   → POST /payments/webhook (corps brut rawBody, HMAC-SHA512 + timingSafeEqual, hors CSRF)
   → express.json(100kb) → cookieParser → requireCsrf (global, mutations) → rateLimit
   ├── /health                       public
   ├── /metrics                      Bearer METRICS_TOKEN (obligatoire en production)
   ├── /auth                         csrf / register / login (5/15 min) / logout / me
   ├── /spaces                       public (catalogue + availability borné à 8 créneaux/j)
   ├── /bookings                     requireAuth + ownership (404 uniforme)
   ├── /bookings/:bookingId/payment  POST (Idempotency-Key SHA-256), GET (?sync=true)
   │                                 [route /payment/refund retirée pour la soutenance — 1cb436a]
   ├── /bookings/:bookingId/qr       GET (propriétaire + statut paid, sinon 404/402)
   └── /qr/verify                    POST (rate-limit 10/min + requireAuth + requireManager)
   ▼
Persistance PostgreSQL (db/init/01-schema.sql, db/init/02-roles.sh)
   ├── users                    rôles contraints, emails uniques
   ├── spaces / availabilities  tarifs serveur
   ├── bookings                 CONSTRAINT no_double_booking (EXCLUDE USING gist + tstzrange)
   ├── payments                 provider_ref UNIQUE, idempotency_key UNIQUE,
   │                            INDEX payments_one_pending_per_booking
   ├── payment_webhook_events   PRIMARY KEY (event_id) — anti-rejeu webhook
   ├── refresh_tokens           token_hash UNIQUE, usage unique
   └── qr_scans                 CONSTRAINT qr_scans_jti_unique UNIQUE (jti),
                                REVOKE UPDATE, DELETE ON qr_scans FROM cowork_app
   (Repli SQLite `better-sqlite3` uniquement conditionnel sans `DATABASE_URL` en dev/tests.)
```

### Actifs à protéger

- Identifiants (e-mails, condensats `bcrypt`) et sessions (`cowork_session` JWT HS256, 1 h).
- Jeton anti-CSRF (`cowork_csrf`, *double-submit*, non `httpOnly` par design, `SameSite=strict`).
- Réservations, créneaux et tarification (calculée exclusivement côté serveur).
- Transactions de paiement, `idempotency_key`, `event_id` webhooks et `clientSecret`.
- Jetons QR signés HMAC-SHA256 (`QR_SIGNING_KEY`) et unicité `jti` (`qr_scans`).
- Secrets d'environnement (`JWT_SECRET`, `QR_SIGNING_KEY`, `METRICS_TOKEN`, `HYPERSWITCH_API_KEY`, `HYPERSWITCH_WEBHOOK_SECRET`, `HYPERSWITCH_PROFILE_ID`, `APP_DB_PASSWORD`).
- Disponibilité du service et intégrité de la chaîne CI/CD.

---

## 2. Couverture explicite des 8 risques exigés pour la soutenance

| # | Risque exigé | Scénario d'exploitation | Contrôles réels vérifiés sur `origin/main` | Risque résiduel |
|---|---|---|---|---|
| **1** | **Manipulation d'une transaction** | Forger un webhook `succeeded`, altérer la transition `failed → succeeded`, ou utiliser un retour client `return_url` falsifié | Signature **HMAC-SHA512** sur octets bruts avant parsing JSON + regex 128 hex + **`timingSafeEqual`** (`src/routes/payments.ts:176-197`) ; aucune validation sur le seul `return_url` (`?sync=true` réinterroge Hyperswitch côté serveur, `src/routes/payments.ts:141-159`) ; transitions finales protégées (`pending → succeeded|failed`, `409` sinon) ; route `POST /:bookingId/payment/refund` **retirée** (`src/routes/payments.ts:168`, `1cb436a`) pour empêcher de garder un QR après remboursement. | Aucun flux de remboursement exposé en soutenance ; si réintroduit plus tard, devra annuler la réservation atomiquement. |
| **2** | **Modification du montant ou du bénéficiaire** | Envoyer un `amountCents` falsifié, modifier le prix côté client ou rediriger le paiement vers un autre marchand | `POST /bookings` utilise un schéma Zod strict et recalcule `priceCents` côté serveur ; `POST /bookings/:bookingId/payment` réutilise exclusivement `booking.priceCents` et `booking.currency` lus en base (`src/routes/payments.ts:89-95`) ; `amount`, `currency`, `merchant_order_reference_id` et `profile_id` (`HYPERSWITCH_PROFILE_ID`) sont fixés côté serveur (`src/services/hyperswitch.ts:143-150`) ; schéma SQL `CHECK (amount_cents >= 0)` (`db/init/01-schema.sql:50`). | Vérifier côté Hyperswitch la configuration du connecteur sandbox (`paypal_test`) et des droits d'administration du Control Center (`9000`). |
| **3** | **Fraude** | Double réservation concurrente du même créneau, paiement partagé/rejoué, réutilisation d'un QR Code ou paiement sur réservation d'autrui | Contrainte PostgreSQL **`no_double_booking`** (`EXCLUDE USING gist`, `db/init/01-schema.sql:41-42`) ; ownership strict sur `/bookings/:id`, `/payment` et `/qr` (`404` uniforme) ; `GET /bookings/:bookingId/qr` exige `booking.status === "paid"` (`402 payment_required` sinon, `src/routes/qr.ts:40-42`) ; `POST /qr/verify` exige `requireManager` (`403`) + signature HMAC + `nbf`/`exp` + **`qr_scans` `UNIQUE(jti)`** (`src/repositories/qr-scan.ts:21-36`). | Un QR photographié reste valable pendant le créneau (`nbf → exp`) jusqu'à son premier scan valide (inhérent au modèle sans vérification biométrique). |
| **4** | **Rejeu d'une transaction** | Rejouer `POST /bookings/:bookingId/payment`, rejouer un webhook Hyperswitch déjà reçu, ou rescanner un QR Code déjà utilisé | En-tête **`Idempotency-Key`** obligatoire et hashé SHA-256 (`src/routes/payments.ts:71-88`), contrainte `idempotency_key TEXT NOT NULL UNIQUE` et index **`payments_one_pending_per_booking`** (`db/init/01-schema.sql:49,57`) ; anti-rejeu webhook via `payment_webhook_events(event_id PRIMARY KEY)` (`db/init/01-schema.sql:60`) ; anti-rejeu QR via `qr_scans` **`CONSTRAINT qr_scans_jti_unique UNIQUE (jti)`** + `REVOKE UPDATE, DELETE ON qr_scans FROM cowork_app` (`db/init/01-schema.sql:77-82`, `db/init/02-roles.sh:10`). | Sans `DATABASE_URL` (mode dev local uniquement), SQLite/mémoire n'offrent pas l'isolation multi-instances PostgreSQL. |
| **5** | **Vol de session ou de token** | Vol via XSS (`localStorage`), interception réseau, CSRF, ou forge de JWT (`alg: none`) | Cookie `cowork_session` en `httpOnly: true`, `secure: true`, `sameSite: "strict"`, `path: "/"` (`src/middleware/requireAuth.ts:21-26`) ; `algorithms: ["HS256"]` épinglé (`src/middleware/requireAuth.ts:52`) ; durée 1 h ; CSRF *double-submit* global en temps constant ; **zéro `localStorage`/`sessionStorage`** pour les secrets et **zéro `dangerouslySetInnerHTML`** dans `web/src/` ; CSP stricte (`src/app.ts:81-86`). | Pas de denylist serveur pour révoquer un JWT avant expiration (≤ 1 h après logout). |
| **6** | **Compromission de comptes** | Brute force, *credential stuffing*, compte de démonstration connu en production, ou élévation de privilège | **Compte seed `test@cowork.ma` / `Password123!` supprimé** (0 occurrence dans `src/` et `db/` sur `origin/main`) ; rate-limit login `5/15 min` (`src/middleware/loginRateLimit.ts`) ; `bcrypt` + `DUMMY_PASSWORD_HASH` anti-oracle temporel au login ; rôle forcé à `"user"` à l'inscription et **relu en base à chaque requête** (`src/middleware/requireAuth.ts:71-78`). | **`409 email_exists`** sur `POST /auth/register` (`src/routes/auth.ts:79`) permet encore d'énumérer les e-mails inscrits ; rate-limit stocké en **`MemoryStore`** (reset au redémarrage, non partagé multi-instance). |
| **7** | **Exposition de données sensibles** | Fuite de PAN/CVV, `clientSecret`, JWT, QR Code ou erreur SQL dans les logs / réponses / navigateur | **Zéro transit de PAN/CVV** vers CoWork grâce à l'iframe SDK web Hyperswitch (`web/src/components/HyperswitchCheckout.tsx`, câblé dans `web/src/pages/PaymentPage.tsx:14,336`) ; **`REDACT_PATHS`** `pino` masque explicitement `password`, `cookie`, `csrf`, `jwtSecret`, `qrSigningKey`, `apiKey`, `api_key`, `["api-key"]`, **`clientSecret`**, **`client_secret`**, `webhookSecret`, `payment_response_hash_key`, `checkoutUrl` (`src/logger.ts:8-33`) ; anti-IDOR `404` uniforme. | **`console.error`** brut subsiste dans `src/middleware/errors.ts:63` (`[internal_error] ${detail}`), pouvant journaliser un fragment d'erreur interne hors redaction `pino`. |
| **8** | **Mauvaise gestion des secrets** | Secrets en dur dans Git, valeurs d'exemple en prod, images altérées ou absence de rotation | Validation Zod **fail-fast** au boot (`src/config.ts:142-253`) : longueur `min(32)` pour `JWT_SECRET`, `QR_SIGNING_KEY`, `METRICS_TOKEN` (obligatoire en prod) et `HYPERSWITCH_WEBHOOK_SECRET` ; valeur d'exemple de `QR_SIGNING_KEY` interdite en production ; format `pk_snd_`/`pk_live_` imposé pour `HYPERSWITCH_PUBLISHABLE_KEY` ; `.env` gitignoré ; scans CI **`gitleaks`**, **`secrets-scan`**, **`Semgrep`**, **`CodeQL`**, **`Trivy`** (`node-forge 1.5.0`, PR #89) et **`ZAP` authentifié** (PR #87). | **Pas de rotation automatisée ni de versionnage (`kid`)** pour `JWT_SECRET`, `QR_SIGNING_KEY` et les clés Hyperswitch ; secrets passés via variables d'env lisibles via `docker inspect`. |

---

## 3. Analyse STRIDE détaillée par sous-système

### 3.1 Authentification & session (`src/routes/auth.ts`, `src/middleware/requireAuth.ts`)

| STRIDE | Menace | Mitigations vérifiées (`origin/main`) | Risque résiduel / suivi |
|---|---|---|---|
| **S** | Usurpation de session | Cookies `httpOnly` + `secure` + `sameSite=strict` (`requireAuth.ts:22-24`) ; JWT `HS256` épinglé (`requireAuth.ts:52`) ; durée 1 h ; rôle **relu en base à chaque requête** (`requireAuth.ts:71-78`) | Pas de denylist serveur (validité résiduelle ≤ 1 h après logout). |
| **S** | Forge de JWT | `JWT_SECRET` `min(32)` obligatoire au boot (`config.ts:146`) ; `sub`/`role` revalidés en base ; `z.uuid()` côté routes | Rotation manuelle uniquement. |
| **S** | Compte seed connu | **Supprimé** : 0 occurrence de `test@cowork.ma` / `Password123!` dans `src/` et `db/` | Risque résolu. |
| **S** | Brute force / *credential stuffing* | Rate-limit login `5/15 min` (`auth.ts:88`, `loginRateLimit.ts`) ; `bcrypt` + `DUMMY_PASSWORD_HASH` ; réponse uniforme `invalid_credentials` | `MemoryStore` (`loginRateLimit.ts:1-9`) : non partagé multi-instance, perdu au redémarrage → Redis en prod. |
| **S** | Énumération à l'inscription | Login protégé | **Écart réel confirmé** : `POST /auth/register` renvoie encore `409 email_exists` (`src/routes/auth.ts:79`). Décision métier `[À VALIDER]`. |
| **T** | Tampering mot de passe | Hachage `bcrypt`, `toPublicUser` exclut `passwordHash`, requêtes SQL paramétrées | Droits DB séparés (`cowork_app`). |
| **R** | Répudiation login | Audit JSON structuré sans secret ni mot de passe | Rétention Loki à garantir en prod. |
| **I** | Fuite d'identifiants | `REDACT_PATHS` (`src/logger.ts:8-33`), zéro `localStorage` | `console.error` dans `src/middleware/errors.ts:63` à migrer vers `pino`. |
| **E** | Escalade de rôle | Rôle forcé `"user"` à l'inscription, relu en base, `requireRole` utilisé sur `/qr/verify` | Surface saine. |

### 3.2 Réservations & espaces (`src/routes/bookings.ts`, `src/routes/spaces.ts`, `db/init/01-schema.sql`)

| STRIDE | Menace | Mitigations vérifiées (`origin/main`) | Risque résiduel / suivi |
|---|---|---|---|
| **S** | Accès booking d'autrui | `requireAuth` + contrôle ownership (`404` uniforme) ; UUIDv4 | Conforme. |
| **T** | Prix / créneau falsifié | Zod strict (`spaceId`/`startsAt`/`endsAt`) ; prix recalculé serveur ; créneaux 1 h pile | Conforme. |
| **T** | Double réservation concurrente | **Résolu en PostgreSQL** : `CONSTRAINT no_double_booking EXCLUDE USING gist (space_id WITH =, tstzrange(starts_at, ends_at) WITH &&)` (`db/init/01-schema.sql:41-42`) | Conforme en mode PostgreSQL. |
| **D** | Spam / épuisement | Rate-limit global (`src/app.ts:102,115`) + rate-limit `POST /bookings` (`src/routes/bookings.ts:45-46`) ; `?date=` borné à 8 créneaux/jour | `MemoryStore` par instance ; pagination recommandée sur `GET /bookings`. |
| **R** | Contestation réservation | Types `booking.created` / `booking.cancelled` définis dans `src/logger.ts:98-99` | Émission systématique à compléter dans les routes. |
| **I** | Fuite / reconnaissance | Filtrage par `userId` JWT ; catalogue `/spaces` public par design | Pagination à prévoir. |
| **E** | Annulation d'autrui | Pas de route d'annulation publique d'un booking payé | Conforme. |

### 3.3 QR Codes (`src/routes/qr.ts`, `src/services/qr.ts`, `src/repositories/qr-scan.ts`)

| STRIDE | Menace | Mitigations vérifiées (`origin/main`) | Risque résiduel / suivi |
|---|---|---|---|
| **S** | Forge de QR Code | `signQr` HMAC-SHA256 (`QR_SIGNING_KEY` `min(32)`, valeur d'exemple interdite en prod, `config.ts:142-145`) ; `timingSafeEqual` ; `nbf`/`exp` | Rotation / `kid` non implémenté. |
| **T** | Altération payload QR | Signature couvrant tout le payload (`bid`, `nbf`, `exp`, `jti`) | Conforme. |
| **R** | Rejeu QR multiple | **Résolu en PostgreSQL** : table `qr_scans` avec `CONSTRAINT qr_scans_jti_unique UNIQUE (jti)` (`db/init/01-schema.sql:77-82`), `REVOKE UPDATE, DELETE ON qr_scans FROM cowork_app` (`db/init/02-roles.sh:10`), `PgScanStore` atomique via `INSERT ... ON CONFLICT DO NOTHING RETURNING id` (`src/repositories/qr-scan.ts:21-36`) | Conforme en mode PostgreSQL. |
| **I** | Fuite du token QR | `GET /bookings/:bookingId/qr` réservé au propriétaire + `booking.status === "paid"` (`404`/`402`, `src/routes/qr.ts:33-42`) ; `qrToken` masqué ; génération locale sans API externe | Fenêtre `nbf → exp` inhérente à la validité du créneau. |
| **E** | Scan par non-manager | `POST /qr/verify` protégé par `verifyRateLimit` (`10/min`), `requireAuth` et `requireManager` (`403`, `src/routes/qr.ts:65-80`) | `MemoryStore` pour `verifyRateLimit`. |

### 3.4 Paiements Hyperswitch (`src/routes/payments.ts`, `src/services/hyperswitch.ts`, `web/src/components/HyperswitchCheckout.tsx`)

| STRIDE | Menace | Mitigations vérifiées (`origin/main`) | Risque résiduel / suivi |
|---|---|---|---|
| **S** | Faux webhook | `POST /payments/webhook` vérifie **HMAC-SHA512** sur octets bruts + regex 128 hex + `timingSafeEqual` (`src/routes/payments.ts:176-197`) | Conforme. |
| **T** | Montant / bénéficiaire falsifié | `amountCents`, `currency`, `merchant_order_reference_id` et `profile_id` imposés côté serveur (`src/routes/payments.ts:89-95`, `src/services/hyperswitch.ts:143-150`) ; retour client jamais suffisant (`?sync=true`) | Conforme. |
| **R** | Double paiement / rejeu webhook | `Idempotency-Key` obligatoire (hash SHA-256), `idempotency_key UNIQUE`, `provider_ref UNIQUE`, `payments_one_pending_per_booking`, `payment_webhook_events(event_id PRIMARY KEY)` (`db/init/01-schema.sql:48-64`) | Route `/payment/refund` retirée pour la soutenance (`1cb436a`) pour éviter un QR actif post-remboursement. |
| **I** | Fuite PAN/CVV ou `clientSecret` | Iframe SDK web Hyperswitch (`9050`, zéro PAN/CVV côté CoWork) ; `clientSecret` / `client_secret` / `payment_response_hash_key` dans `REDACT_PATHS` (`src/logger.ts:24-31`) ; `clientSecret` jamais persisté | Conforme. |
| **D** | Spam sessions paiement | `requireAuth` + `requireCsrf` + rate-limit global + `HYPERSWITCH_TIMEOUT_MS` borné (100–10 000 ms, `config.ts:182`) | `MemoryStore` multi-instance. |

### 3.5 Frontend (`web/src`) & Infrastructure / Supply Chain

| STRIDE | Menace | Mitigations vérifiées (`origin/main`) | Risque résiduel / suivi |
|---|---|---|---|
| **T/I** | XSS → vol de session | Zéro `dangerouslySetInnerHTML`, zéro `localStorage`/`sessionStorage` pour secrets ; CSP stricte (`scriptSrc`, `frameSrc`, `connectSrc` limités à `sdkOriginSet`, `src/app.ts:81-86`) | Conforme. |
| **S** | Chargement SDK malveillant | `HyperswitchCheckout.tsx` câblé dans `PaymentPage.tsx:14,336` avec validation `isAllowedSdkUrl` (`https:`, ou `http:` loopback, terminant par `/HyperLoader.js`) | Conforme. |
| **S** | CSRF / Proxy spoofing | Double-submit `X-CSRF-Token` + `SameSite=strict` ; `trust proxy: false` par défaut | Ne pas passer `trust proxy` à `true` sans restriction d'IP. |
| **T/E** | Image Docker / évasion | Digest SHA-256, non-root, `read_only`, `cap_drop: ALL`, `no-new-privileges` | Rebuild régulier recommandé. |
| **I/D** | Secrets, `/metrics` & dépendances | Fail-fast Zod, `.env` gitignoré, `METRICS_TOKEN` obligatoire en prod ; CI bloquante : `gitleaks`, `Semgrep`, `CodeQL`, `Trivy` (`node-forge 1.5.0`, PR #89), `OSV`, `npm-audit`, `ZAP` authentifié (PR #87) | Rotation des clés non automatisée ; `METRICS_TOKEN` optionnel hors prod. |

---

## 4. Points restants vérifiés et recommandations prioritaires

1. **Énumération à l'inscription (`src/routes/auth.ts:79`)** — `POST /auth/register` renvoie `409 email_exists`. Décision métier `[À VALIDER]` : accepter ce compromis UX ou uniformiser le message.
2. **Rate limiting en mémoire (`MemoryStore`)** — présent dans `src/middleware/loginRateLimit.ts:1-9`, `src/routes/bookings.ts:45-46`, `src/routes/qr.ts:65-66` et `src/app.ts:102,115`. À migrer vers un store **Redis partagé** avant un déploiement multi-instances.
3. **`console.error` dans `src/middleware/errors.ts:63`** — remplacer par `logger.error(...)` (`pino`) pour bénéficier de `REDACT_PATHS`.
4. **Rotation des clés** — définir et automatiser une procédure de rotation (et idéalement un `kid` multi-clés) pour `JWT_SECRET`, `QR_SIGNING_KEY`, `HYPERSWITCH_API_KEY` et `HYPERSWITCH_WEBHOOK_SECRET`.
5. **Émission d'audit métier** — brancher les événements `booking.*`, `payment.*` et `qr.*` déjà typés dans `src/logger.ts:92-104`.
6. **Remboursement (si réactivé après soutenance)** — ne réexposer `POST /:bookingId/payment/refund` qu'avec transition atomique du paiement et annulation/révocation immédiate de la réservation (`paid → cancelled`) et du QR Code associé.
