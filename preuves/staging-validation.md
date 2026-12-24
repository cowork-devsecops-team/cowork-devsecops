# Validation locale du staging - Role C

Date : 24/12/2026
Branche : infra/staging

## 1. Objectif

Valider la compatibilite de l'infrastructure staging avec
la nouvelle version de l'API CoWork.

## 2. Corrections apportees

- Ajout du secret cowork/metrics-token dans AWS Secrets Manager.
- Chiffrement du secret avec la cle KMS du projet.
- Autorisation IAM de lecture du secret pour EC2.
- Recuperation de METRICS_TOKEN dans deploy.sh.
- Injection obligatoire de METRICS_TOKEN dans Docker Compose staging.
- Configuration explicite des origines CORS du staging.

## 3. Validation Terraform

- Terraform : version 1.10.
- Provider AWS : version 6.75.0.
- terraform fmt : PASS.
- terraform init -backend=false : PASS.
- terraform validate : PASS.
- git diff --check : PASS.

## 4. Validation Docker Compose

- Docker Engine : 29.8.2.
- Docker Compose : 5.6.0.
- Validation de la configuration : PASS.
- Code de sortie : 0.
- Construction de l'image API : PASS.
- Installation npm ci --ignore-scripts : PASS.
- PostgreSQL : healthy.
- API en mode production : healthy.
- Endpoint /health : HTTP 200.

Les tests utilisent un projet Docker Compose isole,
des secrets fictifs et des ports limites a localhost.

## 5. Protection des metriques

| Test | Resultat | Statut |
| --- | --- | --- |
| Sans token | HTTP 401 | PASS |
| Token incorrect | HTTP 401 | PASS |
| Token valide | HTTP 200 | PASS |
| Production sans METRICS_TOKEN | ZodError | PASS |
| Code de sortie sans token | 1 | PASS |

Le refus de demarrage sans METRICS_TOKEN confirme
le comportement fail-closed de la configuration.

## 6. Scans Trivy

Version : 0.77.0.
Seuil de blocage : HIGH et CRITICAL.

| Scan | Resultats bloquants | Code de sortie |
| --- | --- | --- |
| Terraform IaC | 0 | 0 |
| Image API - Alpine | 0 | 0 |
| Image API - Node.js | 0 | 0 |

### Observations

- La variable allowed_cidr doit etre renseignee et verifiee
  avant le deploiement AWS.
- Une exception Trivy existe pour les connexions sortantes EC2.
- Le statut EOL d'Alpine 3.25.1 n'a pas pu etre confirme par Trivy.
- Les resultats sont limites aux severites et composants analyses.

## 7. En-tetes de securite observes

- Content-Security-Policy.
- Strict-Transport-Security.
- X-Content-Type-Options: nosniff.
- X-Frame-Options: SAMEORIGIN.
- Referrer-Policy: no-referrer.
- Rate limiting : 100 requetes par minute.

## 8. Limites de la validation

- Aucun terraform apply execute.
- Aucun deploiement AWS reel realise.
- Recuperation effective des secrets AWS non testee.
- HTTPS et TLS PostgreSQL non valides.
- Compatibilite avec Docker Compose 2.29.7 a verifier.
- Workflow CD restant a implementer.
- Captures d'ecran non encore ajoutees.

## 9. Conclusion

La configuration staging est valide localement.
L'API demarre en production avec METRICS_TOKEN.
Les controles d'acces aux metriques fonctionnent.
Les scans Trivy ne signalent aucun resultat bloquant.

Les conteneurs de validation ont ete arretes
sans suppression du volume PostgreSQL.
