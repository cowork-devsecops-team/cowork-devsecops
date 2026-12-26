# Checklist de préparation de l'environnement Staging CoWork

## 1. Objectif

Ce document recense les éléments préparés pour l'environnement Staging CoWork, les validations réalisées localement et les actions restant nécessaires avant tout déploiement AWS.

**Périmètre :** préparation, vérifications techniques locales et documentation. Aucun déploiement AWS ni exécution de `terraform apply` n'est déclaré.

## 2. Configuration prévue dans Terraform

### Instance EC2 et réseau

- [x] Instance EC2 Amazon Linux 2023 de type `t3.small` définie.
- [x] Administration prévue via AWS Systems Manager (SSM).
- [x] Aucun accès SSH entrant configuré.
- [x] Accès entrant à l'API limité au port 3000 et à une adresse IPv4 au format `/32`.
- [x] IMDSv2 obligatoire.
- [x] Volume racine de 20 Go avec chiffrement activé.
- [x] Installation prévue de Docker, AWS CLI v2 et Docker Compose.
- [ ] Vérifier le bootstrap réel sur une instance EC2.

### Permissions et secrets

- [x] Rôle IAM EC2 avec accès SSM et lecture ECR.
- [x] Accès Secrets Manager limité aux quatre secrets du projet.
- [x] Permission KMS prévue pour le déchiffrement des secrets.
- [x] Quatre conteneurs de secrets déclarés dans Terraform :
  - `cowork/postgres-password`
  - `cowork/app-db-password`
  - `cowork/qr-signing-key`
  - `cowork/metrics-token`
- [ ] Renseigner les valeurs des secrets dans AWS Secrets Manager.
- [ ] Vérifier les permissions réelles sur AWS.

### ECR et chiffrement

- [x] Dépôt ECR `cowork-api` déclaré.
- [x] Tags d'image immuables.
- [x] Scan d'image activé à chaque publication.
- [x] Chiffrement ECR avec une clé KMS dédiée.
- [ ] Construire et publier l'image de l'API dans ECR.
- [ ] Vérifier que le tag demandé est disponible avant le déploiement.

### État Terraform

- [x] Backend S3 prévu avec chiffrement et verrouillage.
- [x] Bootstrap déclarant un bucket S3 versionné.
- [x] Chiffrement du bucket avec une clé KMS dédiée.
- [x] Blocage des accès publics.
- [x] Politique refusant les accès sans TLS.
- [ ] Confirmer l'existence et la configuration réelles du bucket et de la clé KMS.
- [ ] Valider l'accès au backend avec le compte AWS autorisé.

#### Initialisation du backend

- Le bootstrap (`infra/bootstrap`) utilise initialement un state local.
- Le bootstrap doit être préparé séparément du déploiement de l'infrastructure principale.
- Le bucket S3 est nommé `cowork-tfstate-<AWS_ACCOUNT_ID>`.
- Le backend de l'infrastructure principale (`infra/main.tf`) doit recevoir le nom de ce bucket via `-backend-config` lors de `terraform init`.
- L'initialisation du backend distant reste en attente de validation du compte AWS et des autorisations nécessaires.

## 3. Configuration Docker Compose

- [x] PostgreSQL 16 configuré avec un volume persistant.
- [x] Port PostgreSQL lié à `127.0.0.1:5433` dans la configuration Compose.
- [x] API configurée sur le port 3000.
- [x] API configurée avec un système de fichiers en lecture seule.
- [x] Suppression des capacités Linux et activation de `no-new-privileges`.
- [x] Attente de l'état healthy de PostgreSQL avant le démarrage de l'API.
- [ ] Définir les véritables origines CORS de l'environnement Staging.
- [ ] Vérifier la compatibilité des fichiers Compose et des scripts DB sur EC2.

## 4. Déploiement

Le script `infra/deploy/deploy.sh` prévoit de récupérer les secrets depuis AWS Secrets Manager, de s'authentifier auprès d'ECR, puis de récupérer et démarrer l'image avec Docker Compose.

Actions restant à réaliser :

- [ ] Confirmer le compte AWS, la région et le budget autorisé.
- [ ] Définir l'adresse IP publique autorisée pour l'accès à l'API.
- [ ] Définir les origines CORS réelles.
- [ ] Vérifier la création et le contenu des quatre secrets.
- [ ] Construire et publier l'image `cowork-api` dans ECR.
- [ ] Préparer le transfert des fichiers nécessaires sur EC2 : fichiers Compose, scripts DB et script de déploiement.
- [ ] Vérifier le fonctionnement de SSM et l'installation des outils sur EC2.
- [ ] Effectuer un déploiement uniquement après autorisation explicite.
- [ ] Vérifier les services, les logs et le endpoint `/health` après déploiement.

## 5. Validations locales

- [x] Configuration Docker Compose locale vérifiée.
- [x] Conteneurs PostgreSQL et API démarrés localement.
- [x] PostgreSQL déclaré healthy.
- [x] API déclarée healthy et endpoint `/health` retournant HTTP 200.
- [x] Tests locaux réalisés sans déploiement AWS.

**Limite :** ces tests locaux ne valident pas l'installation sur EC2, l'accès réel à ECR, la récupération des secrets AWS, SSM ni l'exécution complète du script de déploiement.

## 6. Points de sécurité à surveiller

- L'accès entrant à l'API doit rester limité à une adresse IPv4 `/32`.
- Aucun accès SSH ne doit être ajouté sans nouvelle analyse de sécurité.
- Les secrets ne doivent jamais être enregistrés dans le dépôt Git ou codés en dur.
- La sortie HTTPS vers `0.0.0.0/0` sur le port 443 est prévue pour les besoins SSM, ECR et téléchargements. Cette exception doit être réévaluée, notamment avec des VPC endpoints.
- Les valeurs CORS ne doivent pas conserver les origines localhost en environnement réel.
- Le chiffrement et les permissions du backend Terraform doivent être vérifiés avant son utilisation.

## 7. Limites et statut

Cette checklist décrit la configuration présente dans la PR #45 fusionnee dans main et les vérifications locales rapportées.

Elle ne constitue pas une preuve de déploiement en production ou en staging. À ce stade, aucune création de ressources AWS par `terraform apply` ni aucun déploiement réel sur EC2 n'est déclaré.

Les actions dépendant du compte AWS, du budget et des informations d'intégration restent en attente de validation.
## 8. Validations complementaires du Role C

### Configuration staging - PR 45 (fusionnee)

- [x] Configuration NODE_ENV=production validee.
- [x] METRICS_TOKEN obligatoire en production.
- [x] Origines CORS staging obligatoires.
- [x] Endpoint /health : HTTP 200.
- [x] Endpoint /metrics sans jeton : HTTP 401.
- [x] Endpoint /metrics avec jeton invalide : HTTP 401.
- [x] Endpoint /metrics avec jeton valide : HTTP 200.
- [x] Scan Trivy IaC : 0 HIGH/CRITICAL.
- [x] Scan Trivy image : 0 HIGH/CRITICAL.

Preuve : preuves/staging-validation.md.

### CD securise - PR 55

Les cases cochees ci-dessous attestent de l'implementation
des mecanismes CD et des validations statiques realisees.
Elles ne constituent pas une preuve d'execution complete du CD.

- [x] Workflow CD implemente.
- [x] Verification des security gates sur le SHA exact.
- [x] Blocage du deploiement si un gate echoue.
- [x] Scan bloquant de l'image avant deploiement.
- [x] Verification du checksum de l'image transferee.
- [x] Secrets temporaires masques dans GitHub Actions.
- [x] Validation syntaxique Actionlint.
- [x] Correction du faux positif Gitleaks.
- [x] Les 16 checks de la PR ont ete valides au commit c49235f.
- [x] Roles IAM et fournisseur OIDC declares.
- [x] Protection prevent_destroy ajoutee au bucket et aux cles KMS.
- [ ] Fusionner la PR 55.
- [ ] Demontrer le blocage puis le succes du CD.
- [ ] Valider les permissions IAM et OIDC sur AWS.

Le workflow prevoit un deploiement Docker de test sur
un runner GitHub ephemere, et non un deploiement AWS.
Son execution complete reste a demontrer.

### HTTPS et TLS - PR 56

- [x] Reverse proxy Nginx configure.
- [x] Redirection HTTP vers HTTPS : HTTP 308.
- [x] HTTPS avec certificat local verifie : HTTP 200.
- [x] TLS 1.0 et TLS 1.1 refuses.
- [x] TLS 1.2 et TLS 1.3 acceptes.
- [x] HSTS : max-age=31536000.
- [x] Ports API et PostgreSQL non exposes directement.
- [x] Scan testssl.sh realise.
- [x] TRUST_PROXY=1 prepare pour le Role B.
- [x] Rate limiting valide avec le backend du Role B : 100 HTTP 200 et 10 HTTP 429.
- [ ] Fusionner la PR 56.

Preuves : preuves/staging-tls.md et captures associees
dans la PR 56.

### PostgreSQL TLS - PR 57

- [x] TLS obligatoire pour les connexions TCP applicatives.
- [x] TLS 1.2 minimum configure.
- [x] Connexion TLS 1.3 validee avec psql.
- [x] Verification de la CA et du hostname.
- [x] Connexion sans chiffrement refusee.
- [x] Certificat non approuve refuse.
- [x] Hostname incorrect refuse.
- [x] Authentification SCRAM-SHA-256.
- [x] Permissions minimales de cowork_app verifiees.
- [x] Protection UPDATE et DELETE de qr_scans verifiee.
- [x] Cle privee serveur protegee avec permissions 0600.
- [x] Port PostgreSQL non publie.
- [x] Configuration DATABASE_SSL et DATABASE_SSL_CA_FILE
  compatible avec le backend du Role B.
- [x] Connexion TLS 1.3 validee depuis le backend Node.js.
- [ ] Fusionner la PR 57.

Preuves : preuves/postgresql-tls.md et captures associees
dans la PR 57.

### Architecture

- [x] Schema applicatif actualise.
- [x] Schema cloud actualise.
- [x] Distinction entre controles valides localement,
  ressources Terraform declarees et architecture cible.
- [x] Diagrammes Mermaid et PNG coherents.
- [ ] Fusionner la PR d'architecture actualisee.

Preuves disponibles dans docs/architecture-corrections-clean :
- docs/architecture.md
- preuves/schema-application.png
- preuves/schema-cloud.png

## 9. Conditions de validation finale

- [ ] Obtenir les approbations des PR ouvertes.
- [ ] Executer la demonstration du CD securise.
- [x] Integration locale du backend du Role B, Nginx et PostgreSQL TLS validee.
- [ ] Consolider les preuves dans main.
- [ ] Obtenir un compte AWS autorise pour un deploiement reel.

Les validations HTTPS et PostgreSQL TLS ont ete realisees initialement
separement, puis ensemble lors de l'integration locale B+C. Les certificats sont destines aux tests.

Aucune ressource AWS n'a ete provisionnee.
Aucun deploiement EC2 reel n'a ete valide.

## 10. Validation de l'integration locale B+C - PR 58

Date : 24 decembre 2026.

- [x] Construction Docker du backend integre.
- [x] Demarrage de PostgreSQL, API et Nginx.
- [x] Redirection HTTP 308 vers HTTPS.
- [x] HTTPS avec verification du certificat.
- [x] HSTS actif.
- [x] Isolation reseau de l'API et de PostgreSQL.
- [x] Correction des permissions du certificat public CA.
- [x] Maintien des permissions 0600 des cles privees.
- [x] Connexion Node.js vers PostgreSQL en TLS 1.3.
- [x] Rejet des connexions PostgreSQL non chiffrees.
- [x] Rejet des certificats non approuves.
- [x] Verification du moindre privilege depuis Node.js.
- [x] Rate limiting : 100 HTTP 200 et 10 HTTP 429.
- [x] Anti-rejeu QR sequentiel.
- [x] Anti-rejeu QR concurrent : 1 insertion sur 10.
- [x] Persistance unique du JTI.
- [x] Interdiction UPDATE et DELETE sur qr_scans.
- [x] Nettoyage des conteneurs apres validation.
- [x] Rapport de validation et neuf captures publies.
- [ ] Approbation et fusion de la PR 58.

Preuves : preuves/integration-role-b-c.md.

Pull Request :
https://github.com/cowork-devsecops-team/cowork-devsecops/pull/58

Limites :

- Validation locale uniquement.
- Parcours HTTP QR complet non teste.
- Persistance de tous les repositories non validee.
- Test de falsification X-Forwarded-For non realise.
- Deux captures manquantes, resultats documentes.
- Aucun deploiement AWS.

## 11. Consolidation des preuves CD et PostgreSQL

### PR 55 - CD securise

- [x] Rapport preuves/cd-securise.md publie.
- [x] Capture Gitleaks apres correction publiee.
- [x] Detection du token de test fictif documentee.
- [x] Correction sans exception Gitleaks.
- [x] Distinction entre validation statique et execution CD.
- [ ] Execution complete du CD depuis main.
- [ ] Publication des preuves du blocage et du succes CD.

Commit documentaire : 5b0327f.

### PR 57 - PostgreSQL TLS

- [x] Procedure de correction CA documentee.
- [x] Permissions 0644 du certificat public CA documentees.
- [x] Protection des cles privees maintenue.
- [x] Resultats de validation Node.js documentes.
- [x] Reference vers les preuves de la PR 58 ajoutee.

Commit documentaire : 653001d.

## 12. Bilan final de preparation

Les travaux techniques locaux du Role C sont
largement completes et documentes.

Les validations locales ne remplacent pas une
validation sur une infrastructure AWS reelle.

Les prochaines actions prioritaires sont :

- [ ] Obtenir les approbations des PR restantes.
- [ ] Fusionner les contributions validees.
- [ ] Executer le CD securise depuis main.
- [ ] Demontrer le blocage et le succes du CD.
- [ ] Consolider les preuves finales dans main.

Actions bloquees par l'absence de compte AWS :

- [ ] Provisionnement Terraform reel.
- [ ] Validation du backend S3 et KMS.
- [ ] Validation OIDC et IAM sur AWS.
- [ ] Publication ECR et recuperation des secrets.
- [ ] Validation SSM et deploiement EC2.
- [ ] Validation HTTPS sur un staging AWS reel.

Aucun deploiement AWS reussi n'est revendique.
