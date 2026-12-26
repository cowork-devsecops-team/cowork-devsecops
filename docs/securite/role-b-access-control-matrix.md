# Matrice de contrôle d'accès — Role B

Les résultats « observés » ci-dessous proviennent des tests de contrat du
backend. Les tests injectent des middlewares d'identité/rôle; ils ne valident
pas l'implémentation d'un JWT ou d'un RBAC réel. Sans middleware injecté, les
routes protégées refusent l'accès par défaut.

| Route / ressource | Identité / rôle | Relation à l'objet | Résultat attendu | Résultat observé |
|---|---|---|---|---|
| `GET /spaces` | Anonyme | Sans objet propriétaire | Public pour le comportement actuel | `200`; liste aux champs publics exacts (`tests/spaces.test.ts`) |
| `GET /spaces/{spaceId}/availability` | Anonyme | Sans objet propriétaire | Public pour le comportement actuel | `200` pour un espace existant; `404` pour un espace inconnu (`tests/spaces.test.ts`) |
| `GET /bookings` | Anonyme / identité absente | Sans objet | Refus sans identité | `401`; également refusé si le middleware appelle `next()` sans `req.userId` (`tests/bookings.test.ts`) |
| `GET /bookings` | Utilisateur A ou B | Liste personnelle | Ne retourner que les réservations de l'identité authentifiée | `200`; chaque utilisateur ne voit que sa propre réservation (`tests/bookings.test.ts`) |
| `POST /bookings` | Utilisateur authentifié | Création | `201`; propriétaire issu de l'identité, prix calculé côté serveur | `201`; champ `userId` fourni par le client rejeté, body inconnu rejeté (`tests/bookings.test.ts`) |
| `GET /bookings/{bookingId}` | Utilisateur propriétaire | Propriétaire | `200` | `200` (`tests/bookings.test.ts`) |
| `GET /bookings/{bookingId}` | Autre utilisateur | Non-propriétaire | `404` indistinguable d'un identifiant absent | `404`, même corps que l'identifiant absent (`tests/bookings.test.ts`) |
| `GET /bookings/{bookingId}/qr` | Utilisateur propriétaire | Réservation `pending` | `402`, aucun QR | `402` (`tests/bookings.test.ts`) |
| `GET /bookings/{bookingId}/qr` | Utilisateur propriétaire | Réservation `paid` | `200`, QR signé minimal | `200`, seulement `token`, `validFrom`, `validUntil` (`tests/bookings.test.ts`) |
| `GET /bookings/{bookingId}/qr` | Autre utilisateur | Non-propriétaire | `404` indistinguable d'une réservation absente | `404`, même corps que l'identifiant absent (`tests/bookings.test.ts`) |
| `POST /qr/verify` | Anonyme | Sans objet | `401` | `401` (`tests/qr-route.test.ts`) |
| `POST /qr/verify` | Authentifié non-manager | Sans objet | `403` | `403`; refus aussi par défaut sans `requireManager` (`tests/qr-route.test.ts`) |
| `POST /qr/verify` | Manager injecté par le test | Vérification QR | `200`; premier scan valide, rejeu invalide | Premier scan `valid: true`, rejeu `already_used` (`tests/qr-route.test.ts`) |

Les routes `/auth/*`, le paiement et le webhook restent des contrats futurs
du Role A, explicitement marqués comme non enregistrés dans `createApp`.
L'intégration d'un JWT réel, de rôles persistés et du fournisseur de paiement
reste en attente des décisions de Mohamed; voir
[`role-b-integration-readiness.md`](role-b-integration-readiness.md).
