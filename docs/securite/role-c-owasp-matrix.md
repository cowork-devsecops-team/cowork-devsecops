# Matrice OWASP Top 10:2025 - contribution Role C

Mise a jour : 26 decembre 2026. Proprietaire : Role C (Asmaa Hatti).
Document a remettre au Role A pour assemblage du rapport global.

Perimetre : deploiement, CI/CD, infrastructure Azure et base de donnees.
La securite metier (IDOR, anti-rejeu, disponibilite) releve du Role B
(voir [role-b-owasp-mapping.md](role-b-owasp-mapping.md)). L'authentification
et le paiement relevent du Role A ; le DAST authentifie et le monitoring
relevent du Role D.

Statuts : **Valide** = test execute avec preuve ; **Partiel** = controle en
place, preuve finale ou execution automatisee manquante ; **En attente** =
non execute.

## A02:2025 - Security Misconfiguration

| Risque | Endroit dans CoWork | Controle | Test | Preuve | Etat | Limite |
|---|---|---|---|---|---|---|
| Acces administrateur expose | NSG staging | SSH desactive, seul 443 depuis l'IP admin /32, Deny-All-Inbound | Scan des ports en ecoute, regles NSG | `azure-final-network-security-pass.jpg`, `infra/azure/staging/network.tf` | Valide | HTTPS limite a une IP : pas d'acces public |
| Services internes exposes | Docker Compose Azure | API et DB sans port publie, reseau `backend` internal | `test-security-runtime.sh` | `azure-final-network-security-pass.jpg` | Valide | Verification sur deploiement manuel ; CD automatique en attente |
| Privileges excessifs des conteneurs | Images API, PostgreSQL, Nginx | UID 1000/70/101, `cap_drop: ALL`, `no-new-privileges`, Seccomp, rootfs RO API/Nginx | `test-nonroot-runtime.sh` (CapEff=0, NNP=1, Seccomp=2) | `azure-final-nonroot-runtime-pass.jpg`, `azure-dependencies-nonroot-after.jpg` | Valide | Rootfs PostgreSQL en ecriture (exception justifiee : donnees et fichiers runtime) |
| Mauvaise configuration IaC | `infra/azure/**` | Gate Trivy config HIGH/CRITICAL, `terraform validate` en CI | Workflow `terraform.yml` | `terraform-gate-rouge.jpg`, `terraform-gate-vert.jpg`, `azure-oidc-trivy-pass.jpg` | Valide | Resultat dependant de la base de regles Trivy (0.69.3) |
| Drift d'infrastructure | State distant | `terraform plan -detailed-exitcode` | Apres l'apply OIDC du 26/12 : 18 ressources rafraichies, aucune derive (code 0) | `azure-staging-terraform-no-drift.jpg`, `azure-oidc-apply-verification.txt` | Valide | Pas de detection de drift planifiee |
| Endpoint metriques ouvert | `/metrics` API | Token Bearer obligatoire | `test-metrics.sh` : 401 / 401 / 200 | `azure-final-metrics-pass.jpg` | Partiel | Version avec token invalide aleatoire a re-tester au prochain deploiement |
| Politique HTTP clair | Port 80 | Port 80 ferme (aucune ecoute, NSG Deny) ; HSTS | `test-https.sh` | `azure-final-https-pass.jpg` | Partiel | Absence de redirection 80 -> 443 a confirmer avec l'enseignant |

## A03:2025 - Software Supply Chain Failures

| Risque | Endroit dans CoWork | Controle | Test | Preuve | Etat | Limite |
|---|---|---|---|---|---|---|
| Dependance npm vulnerable | `package-lock.json` | `npm audit`, OSV-Scanner, Trivy fs en CI | Demo lodash 4.17.15 (commit 4496d4c) bloquee puis corrigee (d2c1eb0), jamais fusionnee | `dependance-avant-*.jpg`, `dependance-apres-*.jpg`, `dependance-vulnerable.md` | Valide | npm audit production = 0 ; 18 vulnerabilites moderees de dev suivies |
| Scripts d'installation malveillants | Workflows et Dockerfile | `npm ci --ignore-scripts` partout (ci, dast, security-scans, Dockerfile) | Lint, build, 223 tests unitaires apres fusion de main | Ce document, section "Inventaire npm ci" | Valide | `prepare` (husky) non execute en CI : sans impact sur le build |
| Image de base vulnerable | 3 Dockerfile | FROM epingles par digest, Trivy image HIGH/CRITICAL bloquant, `ignore-unfixed=false` | Job `image-scan` et `build-and-scan` du CD | `azure-postgresql-trivy-before/after.jpg`, `azure-nginx-trivy-before/after.jpg` | Valide | Resultat date ; re-scan a chaque CD |
| Inventaire des composants | SBOM | CycloneDX 1.6 genere en CI (artefact) | Job `sbom` | `sbom-cyclonedx-artefact-github-actions.jpg`, `sbom.md` | Valide | SBOM de l'application, pas des images |
| Action GitHub compromise | `cd.yml` | 5 actions epinglees par SHA complet, `persist-credentials: false`, permissions minimales par job | Actionlint 1.7.7 | `azure-cd-actions-pinned-pass.jpg`, `azure-cd-actionlint-pass.jpg` | Partiel | Les autres workflows utilisent encore des tags (`@v4`) |
| Substitution d'image entre build et deploiement | CD | Archives SHA-256, IDs Docker compares, deploiement par `@sha256` sans rebuild | `load-validated-images.sh`, `publish-validated-images.sh` | `azure-dependencies-acr-digests-pass.jpg` | Partiel | Execution automatisee en attente ; pas de signature (cosign) |
| Deploiement sans controles | CD job `security-gates` | 16 jobs exiges en succes sur le SHA exact de main | Premier run CD | A produire : `azure-cd-run-success.jpg` | En attente | Depend de la fusion #68/#69/#70 et d'OIDC |
| Fuite de secret dans Git | Depot | Gitleaks (CI + workflow dedie), sans allowlist | Snapshot 266 fichiers : 1 puis 0 | `azure-integration-gitleaks-fail.jpg`, `azure-integration-gitleaks-pass.jpg` | Valide | Ne couvre pas le contenu des captures d'ecran |

## A04:2025 - Cryptographic Failures

| Risque | Endroit dans CoWork | Controle | Test | Preuve | Etat | Limite |
|---|---|---|---|---|---|---|
| Transport HTTP faible | Nginx | TLS 1.2/1.3 uniquement, HSTS 31536000 | TLS 1.0/1.1 refuses, 1.2/1.3 acceptes | `azure-final-https-pass.jpg`, `azure-final-external-https-pass.jpg` | Valide | CA privee : clients a configurer |
| Usurpation du serveur | Certificat HTTPS | CA privee, verification sans `-k`, empreinte SHA-256 comparee | Test externe avec CA | `azure-final-ca-integrity-pass.jpg` | Valide | Pas de renouvellement ni revocation automatiques |
| Connexion DB en clair | API -> PostgreSQL | TLS 1.3 obligatoire, CA verifiee | Connexion en clair et CA inconnue refusees | `azure-final-postgresql-tls-pass.jpg`, `azure-postgresql-nonroot-plaintext-rejected.jpg` | Valide | - |
| Vol de cles privees | VM | Cles TLS mode 600, proprietaires 70 et 101 | Controle des permissions | `azure-final-tls-permissions-volume-pass.jpg` | Valide | Cles des CA sur la VM (root) |
| Secrets en clair | Code, images, state | Key Vault RBAC + identite managee ; aucun secret dans Terraform | Recuperation sans affichage, Gitleaks | `azure-staging-keyvault-secrets.jpg` | Valide | Secrets visibles par un admin Docker de la VM |
| State Terraform expose | Storage Account | Chiffrement infrastructure, cle partagee desactivee, TLS 1.2, versioning, RBAC | Tests lock et acces | `azure-bootstrap-storage-security.jpg`, `azure-backend-remote-state.jpg` | Valide | Acces reseau public (authentifie) |
| Secret CI long terme | GitHub -> Azure | OIDC federe (subject `environment:staging`), aucun client secret ; 2 roles a scope ressource | Apply + verification RBAC ; authentification reelle au premier CD | `azure-oidc-apply-verification.txt` ; a produire : `azure-cd-oidc-login-pass.jpg` | Partiel | Login reel en attente des variables staging |

## Inventaire npm ci (critere P2)

| Emplacement | Commande | Etat |
|---|---|---|
| `.github/workflows/ci.yml` (3 jobs) | `npm ci --ignore-scripts` | Conforme |
| `.github/workflows/security-scans.yml` | `npm ci --ignore-scripts` | Conforme |
| `.github/workflows/dast.yml` | `npm ci --ignore-scripts` | Conforme depuis la fusion de main (PR #37) |
| `Dockerfile` | `npm ci --ignore-scripts` | Conforme |

Aucun script d'installation n'est autorise. Validation locale apres fusion :
`npm ci --ignore-scripts`, lint (0 erreur), build, 223/223 tests unitaires,
`npm audit --omit=dev` = 0.
