# Conventions de logs — API CoWork

Responsable : rôle D. Code : `src/logger.ts` et `src/middleware/requestLogger.ts`.

## Le principe

L'API écrit **une ligne JSON par événement** sur la sortie standard. Pas de fichier de log :
Docker garde la sortie du conteneur, et Loki la ramasse telle quelle pour Grafana.

Exemple de ligne pour une requête :

```json
{"level":"info","time":"2026-12-15T07:42:23.923Z","service":"cowork-api","env":"development","reqId":"9c319297-3769-4d87-a002-585bebb49a2e","req":{"method":"GET","path":"/health","ip":"127.0.0.1"},"res":{"statusCode":200},"durationMs":10,"msg":"request_completed"}
```

## Les champs

| Champ | Contenu |
|---|---|
| `level` | `info`, `warn` ou `error` (voir ci-dessous) |
| `time` | date et heure ISO 8601, en UTC |
| `service`, `env` | `cowork-api` et l'environnement (`development`, `production`…) |
| `reqId` | identifiant unique de la requête, généré par le serveur et renvoyé dans l'en-tête `X-Request-Id` |
| `req` | méthode, chemin **sans** query string, adresse IP |
| `res` | code de statut HTTP |
| `durationMs` | durée de traitement en millisecondes |
| `msg` | nom court de l'événement, en `snake_case` ou `domaine.action` |
| `type`, `event` | pour les événements d'audit uniquement (voir plus bas) |

## Les niveaux

- `info` : tout s'est bien passé (requête 2xx/3xx, événement d'audit).
- `warn` : erreur du client (4xx) : mauvaise saisie, accès refusé, trop de requêtes.
- `error` : erreur du serveur (5xx). La stack trace est dans le log, **jamais** dans la réponse au client.

`LOG_LEVEL` dans `.env` change le niveau. Pendant les tests, le logger est muet par défaut.

## Ce qu'on ne logge jamais

Mots de passe, jetons (JWT, refresh token, jeton de QR), cookies, en-tête `Authorization`,
données de carte, secrets. Deux protections :

1. Les en-têtes et la query string ne sont pas journalisés du tout.
2. Les champs `password`, `token`, `accessToken`, `refreshToken`, `qrToken`, `secret`,
   `cardNumber` et `cvc` sont remplacés par `[MASQUE]`, même si quelqu'un les logge par erreur.

Ajouter un champ sensible : l'ajouter à `REDACT_PATHS` dans `src/logger.ts`, avec un test.

## Événements d'audit (pour A et B)

Les actions importantes pour la sécurité sont journalisées avec `audit()`. Ce sont ces lignes
que la détection d'usages anormaux (rôle D) surveillera, par exemple « 10 échecs de connexion
en une minute » ou « le même QR scanné deux fois ».

Dans une route, passer `req.log` en dernier : la ligne porte alors le `reqId` de la requête.

```ts
import { audit } from "../logger";

audit("auth.login.failure", { userId, reason: "bad_password" }, req.log);
audit("booking.created", { userId, bookingId, spaceId }, req.log);
audit("qr.rejected", { bookingId, reason: "expired" }, req.log);
```

Événements prévus :

| Événement | Qui l'émet |
|---|---|
| `auth.register`, `auth.login.success`, `auth.login.failure`, `auth.refresh`, `auth.refresh.reuse` | A (authentification) |
| `booking.created`, `booking.cancelled` | B (réservation) |
| `payment.confirmed`, `payment.failed` | A (paiement) |
| `qr.issued`, `qr.accepted`, `qr.rejected` | B (QR) |

Besoin d'un nouvel événement : l'ajouter au type `AuditEvent` dans `src/logger.ts` par pull request
(relue par D). Ne jamais mettre dans les champs d'audit un mot de passe, un jeton ou une donnée de carte.

## Erreurs dans une route

Ne pas utiliser `console.log`. Lancer une erreur (`throw new AppError(...)`) : le gestionnaire
d'erreurs répond au client, et le logger de requêtes écrit une seule ligne `request_failed`
avec le détail.
