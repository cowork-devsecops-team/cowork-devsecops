# CoWork - Matrice de conformite OWASP du Role C

Date : 24 decembre 2026.

Responsabilite : Infrastructure, Cloud et DevSecOps.

Referentiel : OWASP Top 10:2025.

Cette contribution est destinee a etre integree dans
la matrice globale du projet par le Role A.

## 1. Matrice de conformite

| Referentiel | Risque | Endroit dans CoWork | Controle | Test ou outil | Preuve | Etat |
|---|---|---|---|---|---|---|
| A02 - Security Misconfiguration | Infrastructure mal configuree | Terraform AWS | IMDSv2, absence de SSH entrant, disque chiffre, restrictions reseau | Terraform validate, Trivy IaC | preuves/terraform-gate.md | Validation statique, AWS non deploye |
| A02 - Security Misconfiguration | Privileges excessifs des conteneurs | Dockerfile et Docker Compose | Utilisateur non-root, read-only, cap_drop ALL, no-new-privileges pour API | Revue Dockerfile et Compose | preuves/docker-compose-up.jpg | Valide localement |
| A02 - Security Misconfiguration | Exposition directe des services internes | Nginx, API, PostgreSQL | Ports internes non publies dans la configuration TLS | Test-NetConnection, Docker Compose | preuves/integration-role-b-c.md | Valide localement, PR 58 |
| A02 - Security Misconfiguration | Privileges excessifs en base | PostgreSQL | Compte cowork_app distinct, droits limites, interdiction UPDATE et DELETE sur qr_scans | psql, Node.js pg | preuves/postgresql-tls.md | Valide localement, PR 57 |
| A02 - Security Misconfiguration | Deploiement sans controles | GitHub Actions CD | Verification du SHA exact et des quinze jobs obligatoires | Actionlint, revue du workflow | preuves/cd-securise.md | Implemente, execution CD restante |
| A03 - Software Supply Chain Failures | Dependances vulnerables | package.json et package-lock.json | Scans automatiques et gates de securite | npm audit, OSV-Scanner, Trivy | preuves/dependance-vulnerable.md | Valide avant et apres correction |
| A03 - Software Supply Chain Failures | Composants logiciels non inventories | Pipeline CI | Generation SBOM CycloneDX | CycloneDX | preuves/sbom-cyclonedx-artefact-github-actions.jpg | Valide |
| A03 - Software Supply Chain Failures | Execution de scripts de dependances | Dockerfile et CI | npm ci --ignore-scripts | Revue Dockerfile et workflows | PR 37 | Dockerfile valide, fusion CI restante |
| A03 - Software Supply Chain Failures | Image Docker vulnerable | Image API | Scan HIGH et CRITICAL | Trivy image | preuves/image-scan.md | Valide |
| A03 - Software Supply Chain Failures | Image de base modifiable | Dockerfile | Image Node.js epinglee par digest SHA-256 | Revue Dockerfile | Dockerfile | Implemente |
| A03 - Software Supply Chain Failures | Alteration de l'image transferee | Pipeline CD | Checksum SHA-256 de l'archive Docker | sha256sum | preuves/cd-securise.md | Implemente, execution CD restante |
| A04 - Cryptographic Failures | Communications HTTP non chiffrees | Reverse proxy Nginx | HTTPS, redirection HTTP 308, HSTS, TLS 1.2 minimum | curl, OpenSSL, testssl.sh | preuves/staging-tls.md | Valide localement, PR 56 |
| A04 - Cryptographic Failures | Connexion PostgreSQL non chiffree | API et PostgreSQL | TLS obligatoire, verification CA et hostname | psql, Node.js pg | preuves/postgresql-tls.md | Valide localement, PR 57 |
| A04 - Cryptographic Failures | Certificat non approuve | Connexion PostgreSQL | Verification stricte du certificat serveur | Tests negatifs psql et Node.js | preuves/integration-role-b-c.md | Valide localement, PR 58 |
| A04 - Cryptographic Failures | Divulgation de secrets | Git et CI | Detection Gitleaks, exclusion des fichiers sensibles | Gitleaks, Trivy configuration | preuves/secrets-controles.md | Controles valides |
| A04 - Cryptographic Failures | Secrets cloud insuffisamment proteges | AWS Secrets Manager et KMS | Secrets declares sans valeurs sensibles dans Terraform | Terraform validate, revue IaC | infra/main.tf | Configure, AWS non valide |
| A04 - Cryptographic Failures | Exposition de l'etat Terraform | Backend S3 | Chiffrement KMS, versionnement, blocage public, TLS | Terraform validate, Trivy IaC | infra/bootstrap/main.tf | Configure, backend reel non valide |
| A04 - Cryptographic Failures | Stockage de donnees de carte | Schema PostgreSQL payments | Aucun champ PAN, CVV ou expiration | Revue du schema SQL | db/init/01-schema.sql | Valide au niveau du schema |

## 2. Verification du schema de paiement

La table payments contient :

- id
- booking_id
- provider_ref
- idempotency_key
- amount_cents
- status
- created_at

Aucun champ de stockage de numero de carte,
de CVV ou de date d'expiration n'est present.

Cette verification porte sur le schema SQL.
Elle ne constitue pas un audit complet des flux
de paiement, des logs ou du prestataire.

## 3. Limites et risques residuels

- Aucun deploiement AWS reel n'a ete effectue.
- Le backend S3, KMS et Secrets Manager restent a valider.
- Le workflow CD complet reste a executer depuis main.
- Les certificats TLS sont destines aux tests locaux.
- Le checksum Docker ne constitue pas une signature.
- Les GitHub Actions ne sont pas toutes epinglees par SHA.
- Certaines images de services restent a scanner.
- Les preuves presentes dans des PR ouvertes
  doivent etre consolidees apres leur fusion.

Cette matrice ne constitue pas une certification
de conformite OWASP exhaustive.

## 4. References aux contributions

- PR 37 : npm ci --ignore-scripts.
- PR 45 : configuration staging.
- PR 46 : preuve Trivy.
- PR 47 : preuve SBOM.
- PR 48 : preuve gate Terraform.
- PR 49 : checklist staging.
- PR 55 : CD securise.
- PR 56 : HTTPS et TLS.
- PR 57 : PostgreSQL TLS.
- PR 58 : integration locale B+C.

Les references aux preuves correspondent a main
ou aux branches des PR indiquees selon leur statut.
