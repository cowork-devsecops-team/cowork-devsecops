# Intégration Hyperswitch des paiements CoWork

[SÉCURITÉ] [OPENAPI] [TEST]

## 1. Contexte et périmètre

- Branche de travail : `feat/payments-hyperswitch`.
- Base Git initiale et vérifiée : `50a354d` (`origin/main` au démarrage du travail).
- Objectif : compléter le paiement Hyperswitch sans saisir de données carte dans CoWork.
- État avant : le dépôt contenait une ancienne branche locale de paiement basée sur Stripe, des routes `/payments` incomplètes dans le contrat et aucune implémentation Hyperswitch sécurisée.
- État après : client serveur-à-serveur, SDK web Hyperswitch avec champs de paiement dans une iframe, idempotence PostgreSQL, machine à états, signature webhook brute, contrôles propriétaire/CSRF et documentation OpenAPI sont présents sur le worktree isolé.
- Référence équipe : `/home/mohamed/Projet DevSecOps/CoWork — Répartition du travail et méthode d'équipe.txt`, rôle A (Mohamed) pour authentification/paiement/historique, binôme de relecture A↔B, contrat OpenAPI écrit avant l'intégration.
- Le dépôt cloné `~/Projet DevSecOps/Code/hyperswitch` n'existait pas pendant cette passe. Il n'a donc pas été modifié ni copié.
- Référence publique vérifiée : dépôt `juspay/hyperswitch`, SHA `226fede974a5889afc79552e0f3d8dc2f6b4aef9` (vérifié depuis le dépôt GitHub en lecture seule).
- Fichiers Hyperswitch consultés via GitHub : `api-reference/v1/payments/user-guides.mdx`, `api-reference/v2/revenue-recovery/revenue-recovery--webhook.mdx`, `crates/router/src/lib.rs`, `crates/router/src/core/analytics_report.rs`, `crates/router/src/core/webhooks/types.rs`, `crates/router/src/db/payment_link.rs` et `crates/router/src/routes/payment_link.rs`.

## 2. Architecture et flux

```mermaid
flowchart LR
  U[Utilisateur] -->|session + CSRF| W[Front web]
  W -->|POST booking/id/payment + Idempotency-Key| A[API CoWork]
  A -->|auth/owner/Zod| R[Route paiement]
  R -->|montant depuis la réservation| DB[(PostgreSQL CoWork)]
  R -->|POST /payments sans donnée carte| H[Hyperswitch API]
  H -->|lien de paiement hébergé| R
  R -->|checkoutUrl/status pending| W
  H -->|X-Webhook-Signature-512 sur rawBody| WH[Webhook CoWork]
  WH -->|HMAC-SHA512 + event_id| DB
  DB -->|paid + QR éligible| Q[QR d'accès]
```

1. Le navigateur authentifie la mutation avec `cowork_session`, `cowork_csrf` et `X-CSRF-Token`.
2. La route retrouve la réservation, vérifie le propriétaire et rejette les réservations déjà payées/annulées.
3. Le montant, la devise et l'identifiant stable du paiement sont calculés ou lus côté serveur uniquement.
4. CoWork appelle Hyperswitch avec `api-key`, un `AbortController`, une limite 100 ms à 10 s validée au démarrage et des URL HTTPS contrôlées.
5. Le navigateur reçoit `client_secret`, `publishable_key` et l’URL SDK; les champs carte restent dans l’iframe Hyperswitch.
6. Le webhook vérifie `X-Webhook-Signature-512` sur les octets bruts, rejoue les événements avec `event_id` et n'autorise que les transitions `pending -> succeeded/failed`.

## 3. Fichiers modifiés

| Fichier | Rôle | Changements clés | Marqueurs |
|---|---|---|---|
| `src/config.ts` | Configuration | Mode paiement, timeout, URL Hyperswitch/retour, garde CORS et anti-SSRF | `[SÉCURITÉ]` |
| `src/services/hyperswitch.ts` | Client serveur | Modes disabled/mock/Hyperswitch, hosted link, timeout, erreurs 502/504 | `[SÉCURITÉ]` `[TEST]` |
| `src/routes/payments.ts` | Routes | Auth/CSRF/owner, montant serveur, idempotence, webhook brut | `[SÉCURITÉ]` |
| `src/schemas/payments.ts` | Contrats Zod | Body strict, paramètres UUID, en-tête idempotence, webhook strict | `[SÉCURITÉ]` |
| `src/repositories/payments.ts` | Persistance | Réservation, clé hashée, statuts, replay, transaction webhook | `[SÉCURITÉ]` |
| `src/db.ts` | Schéma SQLite hors paiement | Tables historiques auth/réservations/QR; aucune table paiement SQLite | `[SÉCURITÉ]` |
| `src/app.ts` | Câblage HTTP | Ordre raw webhook, JSON, cookie, CSRF, route paiement | `[FIX]` `[SÉCURITÉ]` |
| `src/logger.ts` | Redaction | Clés/API/Hyperswitch, lien checkout, carte et signatures masqués | `[SÉCURITÉ]` |
| `openapi.yaml` | Contrat | Session cookie, paiement Hyperswitch, CSRF, webhook et erreurs | `[OPENAPI]` |
| `.env.example` | Configuration locale | Variables et placeholders uniquement | `[SÉCURITÉ]` |
| `tests/payments.test.ts` | Tests paiement | Prix, owner, CSRF, idempotence, webhook, timeout, fuite | `[TEST]` |
| `tests/auth.test.ts`, `tests/rateLimit.test.ts` | Tests auth | Comptes/mots de passe éphémères sans fixtures fixes | `[TEST]` |
| `tests/errors.test.ts` | Tests erreurs | Webhooks bruts signés avec secret éphémère | `[TEST]` |

## 4. Contrats API et webhooks

| Méthode | Chemin | Auth/CSRF | Validation | Réponses |
|---|---|---|---|---|
| `POST` | `/bookings/{bookingId}/payment` | Cookie session + CSRF + `Idempotency-Key` | UUID; body strict `{}` | `200`, `400`, `401`, `403`, `404`, `409`, `429`, `502`, `503`, `504` |
| `GET` | `/bookings/{bookingId}/payment` | Cookie session | UUID | `200`, `401`, `404`, `429` |
| `POST` | `/payments/webhook` | Signature HMAC, pas de CSRF navigateur | Raw JSON; Zod webhook | `200`, `400`, `401`, `404`, `409`, `413`, `429` |
| `GET` | `/bookings/{bookingId}/qr` | Cookie session | UUID; réservation `paid` | `200`, `401`, `402`, `404` |
| `POST` | `/qr/verify` | Cookie session; rôle `manager` | Body Zod strict; signature QR | `200`, `401`, `403` |

Hyperswitch vérifié :

| Opération CoWork | Appel Hyperswitch vérifié | Champs vérifiés |
|---|---|---|
| Création | `POST /payments` | `amount`, `currency`, `payment_id`, `payment_link=true`, `return_url` |
| Authentification | En-tête `api-key` | Clé uniquement côté serveur |
| Récupération après réponse 400 | `GET /payments/{payment_id}` | Vérification du `payment_id` stable |
| Webhook | Corps brut signé `X-Webhook-Signature-512` | HMAC-SHA512 hex, clé `payment_response_hash_key`, `event_id` |

### Machine à états

`pending -> succeeded` confirme la réservation `pending -> paid` dans la même transaction.
`pending -> failed` finalise le paiement sans confirmer la réservation.
`succeeded/failed -> autre état` est refusé. Deux événements identiques ou un même état replayé sont neutralisés avec `200`.

### Idempotence

- Le header est validé avec Zod (16–128 caractères alphanumériques/`.`/`_`/`:`/`-`).
- La base conserve uniquement le SHA-256 de la concaténation réservation + clé.
- Une clé réutilisée pour la même réservation/utilisateur/montant/devise reprend le paiement existant.
- Une clé réutilisée pour une autre requête produit `409`.

## 5. Configuration

| Variable | Obligatoire | Rôle | Exemple fictif | Absence |
|---|---|---|---|---|
| `NODE_ENV` | Non | Mode d'exécution | `test` | `development` |
| `PAYMENTS_MODE` | Non | `disabled`, `mock`, `hyperswitch` | `mock` | `disabled` |
| `HYPERSWITCH_BASE_URL` | En mode real | Base API serveur | `https://hyperswitch.example.invalid` | Configuration invalide |
| `HYPERSWITCH_API_KEY` | En mode real | Auth serveur | `<HYPERSWITCH_API_KEY>` | Démarrage refusé |
| `HYPERSWITCH_WEBHOOK_SECRET` | En mode real | Clé HMAC webhook | `<HYPERSWITCH_WEBHOOK_SECRET>` | Démarrage refusé |
| `HYPERSWITCH_TIMEOUT_MS` | Non | Timeout HTTP borné | `5000` | Défaut 5000 ms |
| `PAYMENTS_RETURN_URL` | En mode real | Retour du lien hébergé | `https://cowork.example.invalid/payment-result` | Démarrage refusé |
| `DATABASE_URL` | Obligatoire avec Hyperswitch | PostgreSQL CoWork, séparé de `hyperswitch_db` | `postgresql://cowork_app:<mot-de-passe>@localhost:5433/cowork` | Démarrage refusé |
| `HYPERSWITCH_PUBLIC_API_URL` | En mode Hyperswitch | Origine API autorisée dans la CSP navigateur | `http://localhost:8080` | Démarrage refusé |
| `HYPERSWITCH_WEB_URL` | En mode Hyperswitch | Origine du SDK web chargée dans l’iframe | `http://localhost:9050` | Démarrage refusé |
| `HYPERSWITCH_PUBLISHABLE_KEY` | En mode Hyperswitch | Clé publique `pk_snd_...` ou `pk_live_...` | `<pk_snd_placeholder>` | Démarrage refusé |
| `HYPERSWITCH_PROFILE_ID` | En mode Hyperswitch | Profil Hyperswitch cible | `<profile_id_placeholder>` | Démarrage refusé |
| `CORS_ORIGINS` | Non | Origines explicites | `https://app.cowork.example.invalid` | Origine locale par défaut |

Le mode `mock` est interdit en production. Le mode `disabled` retourne `503` sans simuler de succès.

## 6. Sécurité et menaces

| Contrôle | Implémentation vérifiée |
|---|---|
| Prix serveur | Montant/devise lus depuis la réservation PostgreSQL CoWork; tout montant/devise client est rejeté |
| Anti-IDOR | Lecture/création/payment exige que `booking.userId === req.userId` |
| CSRF/cookies | `cowork_session` HttpOnly/Secure/Strict; `cowork_csrf` non-HttpOnly/Secure/Strict; `X-CSRF-Token` |
| CORS | Liste explicite, `credentials: true`, aucune origine `*` |
| Zod v4 | Body, paramètres, headers et événements webhook stricts |
| Persistance paiement | PostgreSQL CoWork uniquement; SQLite n’est ni importé ni utilisé dans le flux paiement |
| Webhook | HMAC-SHA512 brut, `timingSafeEqual`, fail-closed, limite 100 Kio |
| Replay | Événements stockés par `event_id` et QR par `jti` |
| Anti-SSRF | Schéma HTTPS; bloque credentials/IP publics en production/hosts internes; DNS rebinding à valider en staging |
| Timeout | `AbortController` borné de 100 ms à 10 s |
| Confidentialité | Aucun PAN/CVV/client_secret/JWT/cookie/clé dans les logs ou le navigateur |

Limite connue : la validation actuelle protège les URLs syntaxiquement mais ne résout pas encore le DNS avant chaque appel pour neutraliser un rebinding; cette vérification doit être ajoutée avant mise en production si Hyperswitch utilise un domaine administrable.

## 7. Exécution locale

Mode paiement désactivé:

```bash
cp .env.example .env
npm install
npm run dev
```

Mode mock local:

```bash
cp .env.example .env
PAYMENTS_MODE=mock npm run dev
timeout 30 npm test
curl --max-time 5 -i http://127.0.0.1:3000/health
```

Mode Hyperswitch sandbox: renseigner uniquement des secrets fictifs/éphemeres dans `.env`, puis démarrer avec `PAYMENTS_MODE=hyperswitch`. Aucun credential réel n'est versionné.

Docker Compose vérifié comme contrat de fichiers, sans exécution locale :

```bash
docker compose up --build
```

Le clone local `~/Projet DevSecOps/Code/hyperswitch` était absent; aucune commande Docker Hyperswitch locale n'a été prétendue vérifiée.

## 8. Vérifications

| Vérification | Résultat exact |
|---|---|
| `git diff --check` | Réussi dans le worktree isolé |
| `npm run lint` | `non exécuté (outil absent)` : `npm`/Node absents |
| `npm run build` | `non exécuté (outil absent)` : `npm`/Node absents |
| `timeout 30 npm test` | `non exécuté (outil absent)` : `timeout`/Node/npm absents ou sandbox |
| `npm --prefix web run build` | `non exécuté (outil absent)` : aucun changement `web/src/` dans cette passe |
| `npm --prefix web run lint` | `non exécuté (outil absent)` : aucun changement `web/src/` dans cette passe |
| `semgrep --config .semgrep src/` | `non exécuté (outil absent)` |
| `gitleaks git --staged --redact -v .` | `non exécuté (outil absent)` |
| Capture navigateur | `non exécuté (outil absent)` |
| Intégration Hyperswitch locale | `non exécuté (outil absent)` : clone local absent |

Le dépôt cloné Hyperswitch n'étant pas disponible, le contrat réel a été vérifié via le dépôt public GitHub à la SHA ci-dessus et les chemin exacts listés.

## 9. Limites et relecture

- Revue croisée requise entre rôles A et B avant fusion humaine.
- Une clé sandbox réelle, son secret webhook et un compte staging sont nécessaires pour un test bout-en-bout.
- Le mode `hyperswitch` refuse le démarrage sans `DATABASE_URL` PostgreSQL valide; les modes unitaires `mock`/`disabled` gardent leurs dépôts mémoire injectés.
- TLS, rotation de clés, Key Vault/KMS et DNS rebinding doivent être vérifiés en staging.
- Captures navigateur et preuve ZAP non réalisées dans cet environnement.
- Aucun push, commit, PR, merge ou modification de `main` n'est effectué par cette documentation.
