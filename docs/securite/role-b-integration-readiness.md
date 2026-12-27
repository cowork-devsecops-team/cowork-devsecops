# Préparation des intégrations Role B en attente de Role A

Ce document décrit l'état vérifié et les tests à intégrer lorsque les contrats
du Role A seront confirmés. Il ne remplace pas ces décisions et ne crée pas de
routes de démonstration.

## État actuel vérifié

| Sujet | État du dépôt | Limite |
|---|---|---|
| Accès à `/spaces` et à la disponibilité | Routes publiques; OpenAPI déclare `security: []`. | La politique définitive reste à confirmer par Mohamed. |
| `kind` des espaces | Contrat `desk` / `meeting_room`; PostgreSQL déduit `desk` pour `capacity === 1`, sinon `meeting_room`. | Le mapping métier ne peut pas être choisi ou modifié sans décision de Mohamed. |
| Authentification réservations | Les routes acceptent `requireAuth` injecté; par défaut elles répondent 401. Le contrat du middleware doit définir `req.userId`. | Aucun middleware JWT réel n'est présent dans `src/middleware`; les tests injectent une identité factice. |
| Authentification OpenAPI | Les opérations `/auth/register`, `/auth/login` et `/auth/refresh` sont décrites dans le contrat. | Ces routes ne sont pas enregistrées dans `createApp`. |
| Autorisation gestionnaire | `/qr/verify` exige `requireManager` injecté; sans lui, l'accès échoue avec 403. | Aucun RBAC ou identité persistée n'est implémenté ici. |
| Paiement | Les endpoints de paiement et webhook sont décrits comme futurs dans OpenAPI, mais absents de `createApp`. Le repository a une primitive `markPaid`; aucune intégration Stripe ou webhook ne l'appelle. | Le fournisseur, le contrat et la preuve d'un paiement confirmé relèvent du Role A. |
| Émission du QR | Le QR d'une réservation non `paid` renvoie 402; les tests changent l'état via le repository, sans paiement réel. | Le passage à `paid` doit être déclenché par un événement de paiement authentifié, pas par le client. |

Les tests existants couvrent la validation, l'isolation IDOR, les réservations,
la tarification serveur, le QR, le rejeu PostgreSQL et les refus fail-closed
avec des middlewares de test. Ils ne valident pas la signature d'un JWT réel,
un compte utilisateur persistant, les permissions réelles, Stripe ou son
webhook.

## Matrice de tests à raccorder après décision

| Décision / contrat requis | Tests d'intégration à ajouter ou raccorder |
|---|---|
| Politique publique ou protégée de `/spaces` et disponibilité | Comparer le résultat anonyme et authentifié aux statuts du contrat retenu; vérifier que l'OpenAPI décrit la même politique. |
| Source de vérité et règle de `kind` | Tester plusieurs espaces représentatifs, dont `capacity === 1` et `capacity > 1`, contre les valeurs métiers décidées; modifier le mapping seulement si la décision le demande. |
| Middleware JWT et identité persistée | Tester absence, signature invalide, expiration et identité acceptée; vérifier que l'identité vient des claims validés, jamais d'un champ fourni dans le body. Réutiliser les tests IDOR existants avec le vrai middleware. |
| RBAC gestionnaire | Vérifier qu'un utilisateur authentifié non gestionnaire reçoit 403 et qu'un gestionnaire autorisé peut vérifier un QR; conserver le refus par défaut si le middleware n'est pas câblé. |
| Paiement et webhook signé | Après fixation du fournisseur et du contrat, tester le montant calculé côté serveur, signature invalide, rejeu/idempotence d'événement, et transition unique `pending` → `paid` uniquement sur événement authentifié. |
| QR après paiement | Tester 402 avant confirmation; après webhook de test validé, émission du QR; premier scan accepté et rejeu refusé sur PostgreSQL. |

Ne pas ajouter de tests dépendant d'endpoints absents ou d'un comportement
métier non décidé : cela créerait des tests rouges ou figerait une décision
de Role A. Les tests actuels restent les tests de contrat de Role B jusqu'au
raccordement du middleware et du fournisseur réels.

## Décisions attendues de Mohamed

1. `/spaces` et la disponibilité sont-elles publiques ou protégées?
2. Quelle est la taxonomie et la source métier de `kind`?
3. Quel middleware/authentification JWT et quelle identité utilisateur
   persistée doivent être fournis à `createApp`?
4. Quelle source de rôle et quelle API constituent `requireManager`?
5. Quel fournisseur, flux/idempotence et webhook de paiement sont retenus, et
   quel événement vérifié autorise le passage à `paid`?

Avant ces réponses, aucune authentification, autorisation ou logique de
paiement Role A n'est simulée comme une intégration réelle.
