# CoWork - Azure Staging Security Evidence

## 1. Objective

Deploy a secure Azure staging infrastructure for CoWork,
following the team's decision to migrate from AWS to Azure.

No AWS resources were provisioned.

## 2. Infrastructure

- Region: Spain Central.
- Resource group: rg-cowork-staging.
- Virtual machine: Standard_D2s_v4, Ubuntu 24.04 LTS.
- Trusted Launch, Secure Boot and vTPM enabled.
- OS disk encrypted at rest with platform-managed keys.
- Azure Container Registry Basic.
- Azure Key Vault Standard.
- System-assigned managed identity.
- Dedicated virtual network, subnet and NSG.

## 3. Terraform validation

Terraform 1.10.5 and AzureRM 4.81.0.

Results observed:

- Terraform fmt: PASS.
- Terraform validate: PASS.
- Trivy HIGH/CRITICAL: 0 findings in the local staging scan.
- Terraform plan: 13 resources to add.
- Terraform apply: 13 added, 0 changed, 0 destroyed.
- Post-deployment plan: no changes, exit code 0.

Evidence:

- [Terraform validation](azure-staging-terraform-validate.jpg)
- [Terraform plan](azure-staging-terraform-plan.jpg)
- [Trivy scan](azure-staging-trivy-pass.jpg)
- [No infrastructure drift](azure-staging-terraform-no-drift.jpg)
- [Remote state](azure-staging-remote-state.jpg)

The remote Terraform state is stored in Azure Blob Storage
using Microsoft Entra authentication and blob lease locking.

## 4. Network security

- HTTPS TCP 443 restricted to the administrator public IP /32.
- All other inbound traffic denied.
- No public SSH access.
- SSH service and socket disabled.
- Administration through Azure VM Run Command.
- Key Vault firewall restricted to the administrator IP
  and the staging subnet through a service endpoint.

Default Azure outbound connectivity remains enabled.

## 5. Identity and secrets

The VM uses a system-assigned managed identity.

Scoped permissions:

- AcrPull on the container registry.
- Key Vault Secrets User on the staging vault.

The administrator has Key Vault Secrets Officer permissions
on the staging vault.

ACR administrator and anonymous access are disabled.

Key Vault uses RBAC, soft delete and purge protection.
The retention period is 90 days.

Four secrets were generated without printing their values:

- postgres-password
- app-db-password
- qr-signing-key
- metrics-token

Managed identity authentication, retrieval of all four secrets
and ACR authentication were tested successfully.

Actual application image pull remains to be tested.

Evidence:

- [Key Vault secrets](azure-staging-keyvault-secrets.jpg)

## 6. VM and Docker hardening

Docker Engine, Compose and Azure CLI installed from signed
official package repositories.

Docker daemon protections:

- no-new-privileges enabled.
- Default inter-container communication disabled.
- Live restore enabled.
- JSON log rotation: 10 MB, 3 files.

Runtime security tests confirmed:

- NoNewPrivs enabled.
- Seccomp filtering enabled.
- AppArmor enforcement.
- Effective capabilities removed in the test container.
- Read-only filesystem enforcement.

Evidence:

- [Docker installation](azure-staging-docker-install.jpg)

## 7. TLS certificate preparation

Two independent private certificate authorities were created:

- HTTPS CA for Nginx.
- PostgreSQL CA for the database server.

Certificates use RSA 3072 and SHA-256.

Server certificate validity: 90 days.
CA validity: 365 days.

HTTPS certificate SAN includes the staging public IP.
PostgreSQL certificate SAN includes DNS:db.

Both certificate chains and server identities were verified.

Private keys have permissions 0600 and are owned by root.
Public certificates have permissions 0644.

CA private keys are excluded from the application directory
and will not be mounted into application containers.

Evidence:

- [Certificate permissions](azure-staging-certificates-permissions.jpg)

## 8. CI security gates

The Terraform workflow now includes:

- Existing AWS validation.
- Azure bootstrap fmt, init and validate.
- Azure staging fmt, init and validate.
- Read-only provider lockfiles for Azure.
- Blocking Trivy HIGH and CRITICAL configuration scan.

CI validation does not require Azure credentials
and does not provision resources.

The updated workflow still requires a successful GitHub Actions run.

## 9. Known limitations

- ACR uses a public authenticated endpoint.
- Default outbound network access remains enabled.
- Encryption at host is not enabled.
- Private CA keys remain on the VM, not in an offline PKI.
- Automatic certificate and secret rotation is not configured.
- Installed Docker and Azure CLI package versions are not pinned.
- Azure VM Run Command grants privileged administration.
- GitHub Actions are not yet fully pinned by commit SHA.
- Live application TLS and network segmentation tests are pending.
- GitHub OIDC identity created on 26/12/2026; real OIDC login and Azure CD deployment are pending.
- Application integration with Role B is pending.

## 10. Cost management

Azure free trial with spending limit enabled.
Monthly budget configured at 50 USD.

Budget alerts are notifications, not a hard spending cap.

The VM must be deallocated when staging is not required.
Storage, public IP and registry costs may continue after deallocation.

## 11. Delivery status

Infrastructure provisioned and validated.

Application deployment and production readiness are not claimed
by this document.

## Durcissement du conteneur utilitaire Terraform / Azure CLI

### Detection initiale

La PR #69 a revele une mauvaise configuration HIGH DS-0002
dans infra/azure/Dockerfile : execution avec utilisateur root.

### Correction

- Creation d'un utilisateur dedie cowork.
- UID et GID : 10001.
- Execution finale non-root.
- HOME : /home/cowork.
- AZURE_CONFIG_DIR : /home/cowork/.azure.
- Permissions du repertoire Azure CLI : 0700.
- Nouvelle image locale : cowork-terraform-azure:1.1.
- Nouveau volume : cowork-azure-cli-v2.
- Aucune exception Trivy ajoutee.

### Validations du 25 decembre 2026

| Controle | Resultat |
| --- | --- |
| Construction Docker | PASS |
| Execution non-root | PASS |
| Ecriture dans le volume Azure CLI | PASS |
| Terraform 1.10.5 | PASS |
| Azure CLI 2.94.1 | PASS |
| Authentification Azure persistante | PASS |
| Terraform init | PASS |
| Terraform validate | PASS |
| Terraform plan | Aucun drift, code 0 |
| Trivy Dockerfile | 0 HIGH/CRITICAL |
| Trivy infrastructure | 0 HIGH/CRITICAL |

Aucune ressource Azure modifiee par cette correction.

### Limites

- Trivy 0.70.0 ignore une regle CloudFront necessitant
  une version plus recente.
- Certaines variables Terraform ne sont pas resolues
  lors du scan generique.
- Les gates GitHub doivent confirmer les resultats locaux.
- L'ancien volume d'authentification est conserve
  temporairement pour permettre un retour arriere.
- Les images de base restent referencees par version.

### Validation des gates GitHub apres correction

Le commit c1a6cf9 de la PR #69 a obtenu 16 checks
reussis sur 16, notamment :

- Terraform validate : PASS.
- Terraform gate-securite : PASS.
- Security-scans Trivy : PASS.
- SAST, DAST, Gitleaks, SBOM et image-scan : PASS.

La correction a egalement ete reportee dans la PR #68
via le commit f4b8576 : 16 checks reussis sur 16.

Aucune exception de securite ajoutee pour DS-0002.

### Preuves complementaires

- [Correction DS-0002 - Terraform gate](azure-staging-trivy-ds0002-fixed.jpg)
- [Security-scans Trivy valide](azure-staging-security-scans-pass.jpg)
- [PR 69 - 16 checks reussis](azure-staging-pr69-checks.jpg)

Les branches Bootstrap et Staging ont ete synchronisees
sans conflit. Aucune ressource Azure modifiee.

Ces validations concernent l'infrastructure et la CI.
Le deploiement applicatif reel reste a finaliser.

## Mise a jour - Integration et Secure CD

Le deploiement manuel securise sur Azure a ete realise
et les controles de securite ont ete valides.

Les resultats complementaires sont disponibles dans :

- [Integration securisee B+C](azure-integration.md)
- [Pipeline Secure CD Azure](azure-secure-cd.md)

La VM staging a ete desallouee le 25 decembre 2026
afin de limiter les couts pendant l'attente de
l'activation OIDC.

Les ressources persistantes sont conservees.
La VM devra etre redemarree avant le prochain deploiement.

L'identite OIDC reste a creer apres confirmation
des protections GitHub.

Mise a jour du 26 decembre 2026 : protections GitHub confirmees,
identite OIDC creee (`terraform apply`, 5 ajouts, 0 modification,
0 destruction). Le state compte desormais 18 ressources gerees
(13 + 5) et aucune derive n'est detectee. La VM est restee
desallouee pendant l'operation.
Details : [Secure CD - section 9](azure-secure-cd.md) et
[preuve expurgee](azure-oidc-apply-verification.txt).
