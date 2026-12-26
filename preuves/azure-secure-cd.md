# Secure CD Azure - Role C

Date : 25 decembre 2026

## 1. Objectif

Automatiser le deploiement securise de CoWork sur Azure
staging uniquement apres validation des controles CI
et des security gates.

Le workflow est disponible dans :

[Workflow Secure CD](../.github/workflows/cd.yml)

## 2. Architecture du pipeline

Le pipeline comprend cinq jobs successifs :

1. security-gates
2. build-and-scan
3. deploy-test
4. publish-acr
5. deploy-azure

Flux de deploiement :

    Main
      |
      v
    Security gates
      |
      v
    Build + Trivy
      |
      v
    Artefacts des images validees
      |
      v
    Tests sur runner ephemere
      |
      v
    Authentification Azure OIDC
      |
      v
    Publication ACR par digest
      |
      v
    Azure Run Command
      |
      v
    Staging HTTPS + PostgreSQL TLS
      |
      v
    Tests post-deploiement

Le workflow est declenche manuellement par workflow_dispatch.
Le deploiement est reserve a la branche main.

Une configuration de concurrence limite les executions
simultanees du CD.

## 3. Security gates obligatoires

Le CD controle les resultats des workflows CI
pour le commit exact a deployer.

| Workflow | Job obligatoire |
|---|---|
| CI | lint |
| CI | tests |
| CI | tests-integration |
| CI | secrets-scan |
| CI | openapi-valide |
| SAST | sast-semgrep |
| SAST | sast-codeql |
| DAST | dast-zap |
| Secrets | gitleaks |
| Security scans | npm-audit |
| Security scans | osv-scanner |
| Security scans | trivy |
| Security scans | sbom |
| Security scans | image-scan |
| Terraform | validate |
| Terraform | gate-securite |

Total : 16 controles obligatoires.

Le CD refuse de poursuivre si un controle requis
est absent ou si son resultat n'est pas success.

### Pre-verification du 26/12/2026 (lecture seule)

Comparaison des noms de jobs attendus par security-gates
avec les fichiers de workflow :

| Workflow | main (3500b42) | integration (78f9363) |
|---|---|---|
| ci.yml | tests-integration absent | 5/5 jobs presents |
| security-scans.yml | 5/5 | 5/5 |
| sast.yml, dast.yml, secrets.yml | conformes | conformes |
| terraform.yml | pas de declencheur push main | push main ajoute |

Consequence : un CD lance aujourd'hui sur main serait bloque
par security-gates (tests-integration et terraform.yml
manquants pour le SHA). C'est le comportement attendu. Apres la
fusion de la chaine #68 -> #69 -> #70, le push sur main declenchera
les 6 workflows et les 16 jobs.

Une simulation du job via l'API publique GitHub a confirme le
blocage sur 3500b42 ; une partie des appels a ete limitee par le
quota non authentifie (60 requetes/heure). Elle ne remplace pas un
run reel du CD.

Les resultats doivent correspondre au SHA exact
du commit selectionne.

## 4. Construction et analyse des images

Le job build-and-scan construit trois images Linux amd64 :

- cowork-api
- cowork-postgres
- cowork-nginx

Les images sont associees au SHA du commit.

Les trois images sont analysees avec Trivy.

Politique :

- Severites bloquantes : HIGH et CRITICAL.
- Vulnerabilites non corrigees incluses.
- Code retour bloquant : 1.
- Rapports JSON conserves pendant 14 jours.
- Verification des utilisateurs non-root.

Les images validees sont exportees en archives.
Leurs identifiants et sommes SHA-256 sont conserves.

Les artefacts des images sont conserves pendant un jour.

Les jobs suivants reutilisent ces images sans reconstruction.

## 5. Verification de l'integrite

Le script load-validated-images.sh verifie :

- Les sommes SHA-256 des archives.
- Les identifiants des images Docker chargees.
- L'architecture linux/amd64.
- Les utilisateurs non-root attendus.

Script :

[Chargement des images validees](../infra/azure/deploy/load-validated-images.sh)

Les sommes SHA-256 garantissent la verification
d'integrite des fichiers transferes.

Elles ne constituent pas une signature independante
de provenance des images.

## 6. Tests sur runner ephemere

Le job deploy-test utilise un runner GitHub temporaire.

Il genere quatre secrets aleatoires de test :

- Mot de passe administrateur PostgreSQL.
- Mot de passe applicatif PostgreSQL.
- Cle de signature QR.
- Token de protection des metriques.

Les secrets sont masques dans les logs.

Deux autorites de certification temporaires sont generees
pour HTTPS et PostgreSQL.

Les cles privees des CA temporaires sont supprimees
apres generation des certificats.

Le deploiement de test utilise uniquement les images
deja construites et analysees.

Controles implementes :

- Healthcheck API.
- HTTPS TLS 1.2 et TLS 1.3.
- Verification de la chaine de confiance.
- Presence de HSTS.
- PostgreSQL TLS 1.3.
- Rejet des connexions PostgreSQL sans TLS.
- Rejet des autorites non approuvees.
- Privileges limites de cowork_app.
- Protection des metriques : 401, 401, 200.
- Execution non-root des trois services.
- Absence de capabilities effectives.
- NoNewPrivs et Seccomp.
- Absence de ports API et PostgreSQL publies.
- Reseau backend interne.

Le nettoyage est configure pour etre execute
meme en cas d'echec.

Il supprime les conteneurs, volumes de test,
reseaux et certificats temporaires.

Script :

[Generation PKI temporaire](../infra/azure/deploy/generate-ci-pki.sh)

## 7. Authentification Azure OIDC

L'authentification utilise une identite managee
dediee a GitHub Actions.

Aucun client secret Azure permanent n'est necessaire.

Configuration Terraform :

[Identite federative OIDC](../infra/azure/staging/github-oidc.tf)

Parametres de federation :

- Issuer : https://token.actions.githubusercontent.com
- Audience : api://AzureADTokenExchange
- Subject :
  repo:cowork-devsecops-team/cowork-devsecops:environment:staging

L'environnement GitHub staging est cree.

Protections lues le 26/12/2026 via l'API publique GitHub
(`GET /environments/staging`, `/deployment-branch-policies`) :

| Regle | Valeur |
|---|---|
| Branches de deploiement | Politique personnalisee : `main` uniquement |
| Required reviewers | 4 utilisateurs de l'equipe |
| Prevent self-review | Active : l'auteur du run ne peut pas s'auto-approuver |
| Bypass administrateur | Desactive (`can_admins_bypass=false`) |

Les deux jobs publish-acr et deploy-azure utilisent
l'environnement staging : une approbation est demandee
pour chacun.

Regles de la branche main (`GET /rules/branches/main`) :

- Suppression interdite, force-push interdit.
- Pull request obligatoire, 1 approbation.
- 7 checks obligatoires : lint, tests, secrets-scan,
  openapi-valide, sast-semgrep, sast-codeql, image-scan.

Les 9 autres jobs (tests-integration, dast-zap, gitleaks,
npm-audit, osv-scanner, trivy, sbom, validate, gate-securite)
ne bloquent pas une fusion. Le job security-gates du CD
les exige tous en succes sur le SHA de main avant deploiement :
un echec n'est donc pas deployable. Recommandation a l'admin :
les ajouter aux checks obligatoires et activer
"dismiss stale reviews".

### Variables GitHub

Les variables suivantes doivent etre configurees
dans l'environnement staging :

- AZURE_CLIENT_ID
- AZURE_TENANT_ID
- AZURE_SUBSCRIPTION_ID

Ces identifiants ne sont pas des mots de passe.

Le droit id-token: write est limite aux jobs
publish-acr et deploy-azure.

## 8. Permissions Azure

L'identite GitHub dispose, apres application Terraform,
des permissions suivantes :

| Permission | Perimetre |
|---|---|
| AcrPush | Registre ACR staging |
| virtualMachines/read | VM staging |
| virtualMachines/runCommand/action | VM staging |

Aucune permission directe sur Key Vault n'est attribuee
a cette identite.

Attention : Azure Run Command permet une execution
privilegiee sur la VM.

L'identite GitHub peut donc indirectement acceder
aux ressources et secrets accessibles depuis cette VM.

La protection de main et de l'environnement staging
est indispensable.

## 9. Validation Terraform OIDC

Les controles suivants ont ete executes :

| Controle | Resultat |
|---|---|
| Terraform fmt | PASS |
| Terraform validate | PASS |
| Trivy configuration HIGH/CRITICAL | 0 |
| Ressources a creer | 5 |
| Ressources a modifier | 0 |
| Ressources a detruire | 0 |
| Terraform plan | Code retour 2 |

Preuves :

- [Terraform validate](azure-oidc-terraform-validate.jpg)
- [Trivy OIDC](azure-oidc-trivy-pass.jpg)
- [Plan Terraform OIDC](azure-oidc-terraform-plan.jpg)

Le plan est valide mais n'a pas encore ete applique.

### Plan regenere le 26 decembre 2026

Commit de travail : fusion de main (3500b42) dans
integration/azure-role-b-c. Terraform 1.10.5, AzureRM 4.81.0,
lockfile en lecture seule.

| Controle | Resultat |
|---|---|
| terraform init (backend distant) | PASS |
| terraform fmt -check -recursive | PASS (code 0) |
| terraform validate | PASS |
| Ressources existantes rafraichies | 13 + 1 data source, sans changement |
| Ressources a creer | 5 (identite, credential federe, role personnalise, 2 assignations) |
| Ressources a modifier / detruire | 0 / 0 |
| Code retour plan | 2 |
| Avertissement resource_group_name deprecie | Absent (parent_id utilise) |

Preuve : [Plan OIDC regenere, GUID masques](azure-oidc-terraform-plan-fresh.txt)

Etat de la VM verifie avant le plan : VM deallocated.

### Application du 26 decembre 2026

Pre-controles avant apply :

- Abonnement et tenant actifs identiques a ceux du plan.
- Tous les scopes du plan dans ce meme abonnement.
- Plan inchange : create=5, no-op=13, aucune modification
  ni destruction.

| Controle | Resultat |
|---|---|
| terraform apply oidc.tfplan | Apply complete! 5 added, 0 changed, 0 destroyed |
| Credential federe | 1 : github-staging, issuer GitHub, subject environment:staging, audience api://AzureADTokenExchange |
| Attributions RBAC de l'identite | 2 exactement : AcrPush (ACR) et CoWork Staging VM Deployment (VM) |
| Attributions abonnement / groupe de ressources | 0 |
| Role personnalise | 2 actions, 0 notActions, 0 dataActions, assignable au seul groupe staging |
| Derive apres apply | Aucune (plan code 0, 18 ressources rafraichies) |
| VM | Restee desallouee |
| Fichier oidc.tfplan local | Supprime apres validation |

Preuve : [Apply, RBAC et derive, GUID masques](azure-oidc-apply-verification.txt)

Notes :

- La lecture RBAC par `--assignee` echoue (AADSTS530035) :
  les security defaults du tenant bloquent l'appel Microsoft
  Graph depuis la session CLI. La verification a ete faite
  via ARM seul, en filtrant sur principalId, sans modifier
  la politique de securite.
- AzureRM 4.81.0 signale que `parent_id` est renomme
  `user_assigned_identity_id` (suppression en v5.0). A traiter
  dans une PR distincte avec un plan relu ; aucun impact actuel.

Risque a surveiller au premier CD : `az acr login --name` et
`az acr repository show` peuvent exiger une lecture ARM ou des
metadonnees que le role AcrPush ne couvre pas. En cas de refus 403,
proposer un ajustement minimal limite a l'ACR, sans Contributor.

## 10. Publication des images dans ACR

Le job publish-acr :

1. Recupere les artefacts valides.
2. Verifie leur integrite.
3. Authentifie GitHub a Azure via OIDC.
4. Publie les trois images dans ACR.
5. Recupere les digests du registre.
6. Verifie les images recuperees par digest.
7. Transmet les references immuables au job suivant.

Script :

[Publication des images](../infra/azure/deploy/publish-validated-images.sh)

La publication manuelle des images candidates a deja
ete realisee et validee.

La publication automatisee via OIDC reste a tester.

## 11. Deploiement Azure

Le job deploy-azure utilise Azure Run Command.

Le transfert des fichiers repose sur :

- Une liste explicite de fichiers autorises.
- La recuperation depuis le commit exact.
- La verification SHA-256 de l'archive.
- La verification SHA-256 des fichiers extraits.
- Des permissions de fichiers restrictives.

Les certificats et le volume PostgreSQL existants
sont conserves.

La VM utilise sa propre identite managee pour :

- Recuperer les images ACR par digest.
- Recuperer les secrets depuis Key Vault.

Le deploiement interdit la reconstruction des images
et utilise les references validees.

Le redemarrage force permet de recreer les conteneurs
avec la configuration et les secrets recuperes.

Ce dernier changement est valide syntaxiquement,
mais reste a tester sur Azure.

Scripts :

- [Transfert des fichiers](../infra/azure/deploy/transfer-deployment-files.sh)
- [Orchestration CD Azure](../infra/azure/deploy/deploy-azure-cd.sh)
- [Deploiement staging](../infra/azure/deploy/deploy-staging.sh)

## 12. Controles post-deploiement

Cinq scripts sont executes apres le deploiement :

- test-https.sh
- test-postgresql-tls.sh
- test-metrics.sh
- test-security-runtime.sh
- test-nonroot-runtime.sh

Les scripts verifient des marqueurs explicites de succes.

Le CD ne se contente pas du code retour Azure CLI,
car celui-ci ne garantit pas toujours le succes
du script distant.

Ces cinq controles ont deja ete executes avec succes
sur le staging Azure lors du deploiement manuel.

Leur execution automatisee reste a confirmer.

## 13. Securisation GitHub Actions

Les cinq references distinctes aux actions externes
du workflow CD sont verrouillees par SHA complet.

Actions concernees :

- actions/checkout
- actions/download-artifact
- actions/upload-artifact
- aquasecurity/trivy-action
- azure/login

Aucune reference directe non verrouillee ne subsiste
dans cd.yml.

Le checkout utilise persist-credentials: false.

Les permissions GitHub sont limitees selon les jobs.

Preuve :

[Actions verrouillees par SHA](azure-cd-actions-pinned-pass.jpg)

## 14. Validation statique

| Controle | Resultat |
|---|---|
| Actionlint 1.7.7 | PASS |
| Validation syntaxique Bash | 26/26 (30/30 le 26/12 apres fusion de main) |
| Actions distinctes verrouillees | 5/5 |
| References directes non verrouillees | 0 |
| git diff --check | PASS |

Preuve :

[Actionlint final](azure-cd-actionlint-pass.jpg)

La capture de validation des 26 scripts Bash
n'est pas disponible dans le dossier actuel.

Les resultats ont ete observes dans le terminal.

La validation statique ne remplace pas
une execution complete du workflow GitHub Actions.

## 15. Limites et risques residuels

- Checks de main non tous obligatoires (7/16) ; compense par security-gates.
- Variables GitHub staging non configurees.
- Authentification OIDC reelle non testee.
- Permissions Azure minimales a confirmer en execution.
- Pipeline CD complet non execute.
- Aucun rollback automatique.
- Aucun backup automatique avant chaque CD.
- Transfert des fichiers non transactionnel.
- Aucune migration automatique de la base existante.
- Interruption temporaire possible pendant le redeploiement.
- Pas de signature independante des images.
- Les actions transitives et les autres workflows
  ne sont pas tous verrouilles par SHA.
- Les secrets applicatifs restent accessibles
  aux administrateurs privilegies de la VM.
- Integration fonctionnelle du Role A encore necessaire.

## 16. Etat de validation

| Composant | Etat |
|---|---|
| Infrastructure Azure | Deployee |
| Images securisees | Construites et analysees |
| Publication ACR manuelle | Validee |
| Deploiement manuel | Valide |
| Tests de securite Azure | Valides |
| Workflow Secure CD | Implemente |
| Validation statique CD | Validee |
| Environnement GitHub staging | Cree |
| Restriction a main | Confirmee par administrateur |
| Required reviewer | Confirme (4 reviewers, prevent self-review, 26/12) |
| Identite OIDC Azure | Creee le 26/12 ; RBAC verifie ; sans derive |
| Variables OIDC | Valeurs transmises a l'admin ; creation en attente |
| Execution CD de bout en bout | En attente |

## 17. Conclusion

Le pipeline Secure CD Azure est implemente et valide
statiquement.

Le deploiement manuel securise et les controles
post-deploiement ont ete valides sur Azure staging.

La validation finale de l'automatisation necessite
l'activation OIDC, la configuration GitHub et une
execution complete du workflow depuis main.

Documents complementaires :

- [Bootstrap Azure](azure-bootstrap.md)
- [Infrastructure staging](azure-staging.md)
- [Integration B+C](azure-integration.md)
