# Cartographie OWASP — contribution Role B

Cette note est un complément Role B indépendant. Elle ne modifie pas la
matrice OWASP du Role C. Références de classification:

- [OWASP Top 10:2025](https://owasp.org/Top10/2025/), notamment A04
  Cryptographic Failures.
- [OWASP API Security Top 10:2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/).

## OWASP Top 10:2025 — A04 Cryptographic Failures

| Risque examiné | Contrôle Role B | Preuve / état |
|---|---|---|
| Intégrité et authenticité du QR | HMAC-SHA-256, comparaison de signature en temps constant; vérification de fenêtre temporelle et anti-rejeu. | `src/services/qr.ts`, `tests/qr.test.ts`, `tests/qr-route.test.ts`, `tests/integration/qr-scan-pg.test.ts`. |
| Protection de la clé QR | Clé lue depuis l'environnement, longueur minimale de 32 caractères, valeur d'exemple refusée en production. | `src/config.ts`, `.env.example`; la cible Secrets Manager apparaît dans `docs/architecture.md`, mais un déploiement effectif n'est pas prouvé. |
| Cycle de vie de la clé | Une seule clé active; rotation invalidant les QR déjà signés et nécessitant leur réémission. | [`qr-signing-key.md`](qr-signing-key.md); aucune rotation réelle ni capacité multi-clé démontrée. |
| Transport PostgreSQL | TLS configurable avec vérification obligatoire du certificat lorsque TLS est activé. | `src/config.ts`, `src/db.ts`, preuves historiques TLS; ne constitue pas une preuve de configuration d'un déploiement distant. |
| Détection de secrets exposés | Gitleaks et `secrets-scan` restent actifs. | Ils échouent sur la tête publiée de PR #61; deux détections JWT historiques restent à confirmer par le propriétaire. Voir `preuves/role-b-gitleaks-analysis.md`. |

**État A04:** contrôles de signature et de transport présents; gestion
opérationnelle de la clé non validée et alertes de secrets non résolues. Aucun
secret ni JWT n'est reproduit ici.

## OWASP API Security Top 10:2023

| Risque | Contrôle Role B vérifiable | Statut / limite |
|---|---|---|
| API1 — Broken Object Level Authorization | Propriétaire vérifié pour lecture et émission QR; les autres utilisateurs reçoivent le même `404` qu'un objet absent. | Tests unitaires et démonstration isolée IDOR; middleware d'identité réel en attente de Role A. |
| API2 — Broken Authentication | Routes protégées refusent l'absence d'identité; l'identité doit provenir de `req.userId`. | **En attente:** aucun validateur JWT réel n'est présent dans ce périmètre; tests avec middleware simulé seulement. |
| API3 — Broken Object Property Level Authorization | Schémas d'entrée stricts; prix et propriétaire ne sont pas contrôlés par le client; tests vérifient les clés exactes des réponses publiques. | Tests `tests/bookings.test.ts`, `tests/spaces.test.ts`, `tests/qr-route.test.ts`; JWT, secrets de paiement et champs de données personnelles non intégrés. |
| API4 — Unrestricted Resource Consumption | Limites de débit sur les créations de réservations et les scans QR, ainsi qu'une limite globale. | Tests 429 présents; le stockage de limite est en mémoire et ne prouve pas une limite coordonnée entre plusieurs instances. |
| API5 — Broken Function Level Authorization | `POST /qr/verify` exige `requireManager`; refus 403 par défaut. | **En attente:** rôle réel et middleware fourni par Role A non raccordés; tests avec stub. |
| API6 — Unrestricted Access to Sensitive Business Flows | Calcul de prix serveur, contrainte anti-double-réservation, QR indisponible avant statut `paid`, anti-rejeu. | Tests et preuves After disponibles; preuve Before de double réservation bloquée en attente d'Asmaa. |
| API7 — Server Side Request Forgery | Aucun endpoint Role B ne récupère de ressource distante à partir d'une URL fournie par le client dans le périmètre audité. | Non applicable au flux observé; aucun test SSRF dédié. |
| API8 — Security Misconfiguration | Helmet, liste CORS explicite, limite de taille JSON, validation fail-closed de la configuration et TLS PostgreSQL strict. | Configuration et tests dans le dépôt; la configuration d'un déploiement réel doit être vérifiée séparément. |
| API9 — Improper Inventory Management | OpenAPI couvre les routes runtime; les opérations Auth/Paiement/Webhook non implémentées sont signalées comme futures. | Contrat consultable dans `openapi.yaml`; aucun inventaire de versions/hôtes déployés n'est fourni ici. |
| API10 — Unsafe Consumption of APIs | Aucun appel à une API tierce n'est implémenté par le flux Role B vérifié. | Stripe/webhook restent absents et relèvent de Role A; aucun test de consommation tierce n'est revendiqué. |

La matrice globale Role C reste la propriété de ce rôle; les constats ci-dessus
peuvent être repris par son propriétaire après revue, sans modifier son
document ni attribuer ses contrôles à Role B.
