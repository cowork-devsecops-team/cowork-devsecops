# Checklist de préparation de l'environnement Staging CoWork

## 1. Objectif

Ce document recense les éléments préparés pour l'environnement Staging CoWork, les validations réalisées localement et les actions restant nécessaires avant tout déploiement AWS.

**Périmètre :** préparation et vérification documentaire uniquement. Aucun déploiement AWS ni exécution de `terraform apply` n'est déclaré.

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
- [x] Accès Secrets Manager limité aux trois secrets du projet.
- [x] Permission KMS prévue pour le déchiffrement des secrets.
- [x] Trois conteneurs de secrets déclarés dans Terraform :
  - `cowork/postgres-password`
  - `cowork/app-db-password`
  - `cowork/qr-signing-key`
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
- [ ] Vérifier la création et le contenu des trois secrets.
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

Cette checklist décrit la configuration présente dans la branche `infra/staging` et les vérifications locales rapportées.

Elle ne constitue pas une preuve de déploiement en production ou en staging. À ce stade, aucune création de ressources AWS par `terraform apply` ni aucun déploiement réel sur EC2 n'est déclaré.

Les actions dépendant du compte AWS, du budget et des informations d'intégration restent en attente de validation.