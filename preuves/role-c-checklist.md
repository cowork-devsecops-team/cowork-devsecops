# Role C - bilan et checklist de cloture

Mise a jour : 26 decembre 2026. Tout point non prouve reste "En attente".

## 1. Etat verifie le 26/12 (API GitHub publique et Azure CLI)

| Element | Etat |
|---|---|
| PR #68 (bootstrap, base main) | Ouverte, non fusionnee |
| PR #69 (staging, base infra/azure-staging) | Ouverte, non fusionnee, mergeable |
| PR #70 (integration B+C + CD, base infra/azure-staging-resources) | Ouverte ; 17/17 checks verts sur dca0903 |
| main | 3500b42, protegee ; 5 workflows verts sur ce SHA ; cd.yml et terraform.yml pas encore sur main |
| Environnement GitHub staging | Branche `main` seule ; 4 reviewers ; prevent self-review ; bypass admin desactive |
| Regles de main | Suppression et force-push interdits ; PR + 1 approbation ; 7 checks obligatoires |
| PR #70 apres push (78f9363, 7173731, 7ad50c6) | 17/17 checks verts a chaque commit, dont tests-integration et dast-zap avec --ignore-scripts |
| PR #68 / #69 | 16/16 checks verts chacune ; aucune review |
| Variables staging | Non verifiables sans droit admin |
| VM vm-cowork-staging | VM deallocated |
| Identite OIDC Azure | Creee le 26/12 (5/0/0) ; 2 attributions RBAC verifiees ; aucune derive |

## 2. Travaux realises le 26/12

| Tache | Resultat | Preuve |
|---|---|---|
| Recuperation des 6 captures de l'incident CI | SHA-256 identiques apres copie, relues, sans secret | `azure-integration.md` section 14 |
| Fusion locale de origin/main | Sans conflit ; seul `dast.yml` change (`--ignore-scripts`) | Commit de fusion |
| npm ci --ignore-scripts, lint, build, tests unitaires | 0 erreur lint (14 warnings), build OK, 223/223 | Sortie terminal |
| npm audit production | 0 vulnerabilite | Sortie terminal |
| Actionlint 1.7.7 | 0 erreur sur cd.yml ; 2 warnings shellcheck pre-existants dans dast.yml (Role D, non modifie) | Sortie terminal |
| bash -n | 30/30 | Sortie terminal |
| Terraform init / fmt / validate / plan | PASS / PASS / PASS / 5-0-0 | `azure-oidc-terraform-plan-fresh.txt` |
| Diagrammes Azure application + cloud | Ecrits | `docs/architecture.md` |
| Matrice OWASP A02/A03/A04 | Ecrite | `docs/securite/role-c-owasp-matrix.md` |

Tests d'integration PostgreSQL : non relances localement (Node absent sur
l'hote ; le globalSetup lance Docker avec des chemins hote). Relances par la
CI de la PR #70 sur 78f9363 : tests-integration success.

Plan OIDC re-audite le 26/12 (`terraform show -json oidc.tfplan`) :
applyable, 13 no-op, 5 create, 0 update/delete ; scopes ACR seul et VM seule ;
role personnalise sans data action ; subject `environment:staging`.

## 3. Message a transmettre a l'administrateur GitHub

> Bonjour, l'identite Azure dediee a GitHub Actions (OIDC) est creee pour
> l'environnement staging. Pour activer le Secure CD du Role C, merci de :
>
> 1. Dans Settings > Environments > staging > **Environment variables**
>    (et non Environment secrets), creer les 3 variables suivantes avec les
>    valeurs que je t'envoie en message prive :
>    `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`.
>    Ce sont des identifiants publics, pas des mots de passe ; aucun client
>    secret Azure n'est utilise. Ne pas les creer au niveau du depot :
>    seuls les jobs de l'environnement staging doivent les recevoir.
> 2. Conserver les protections actuelles de staging (verifiees le 26/12) :
>    branche `main` uniquement, 4 reviewers, "Prevent self-review" actif,
>    pas de bypass administrateur. Le Secure CD demandera 2 approbations
>    (publication ACR puis deploiement).
> 3. Recommande : ajouter aux checks obligatoires de `main` les jobs
>    tests-integration, dast-zap, gitleaks, npm-audit, osv-scanner, trivy,
>    sbom, validate et gate-securite, et activer "Dismiss stale approvals".
> 4. M'envoyer une capture de la page staging montrant les regles et les
>    noms des 3 variables (valeurs masquees ou hors champ).

## 3 bis. Procedure de fusion et de premier Secure CD

Etat au 26/12 : #68 et #69 a 16/16 checks verts, #70 a 17/17 sur 7ad50c6 ;
aucune review sur les trois PR (main exige 1 approbation). Test a blanc
`git merge-tree` contre main 3500b42 : 0 conflit pour les trois branches.

Message a envoyer aux reviewers :

> Bonjour, les PR du Role C sont pretes pour revue, dans cet ordre :
> #68 (bootstrap Terraform Azure, 27 fichiers), #69 (infrastructure staging,
> 36 fichiers), #70 (integration B+C et Secure CD, 141 fichiers). Checks :
> 16/16, 16/16 et 17/17 verts ; aucun conflit avec main. Points a regarder
> en priorite : `infra/azure/staging/github-oidc.tf` (droits OIDC limites a
> l'ACR et a la VM), `.github/workflows/cd.yml` (gates, approbations staging)
> et `infra/azure/deploy/`. Role B : merci de relire `src/` et
> `tests/integration/` (incident CI #199 documente dans
> `preuves/azure-integration.md` section 14).

Etapes, chacune soumise a accord :

1. Approbation puis fusion de #68 dans main en **merge commit** (pas de squash
   ni rebase : #69 et #70 contiennent les commits de #68). Ne pas supprimer la
   branche `infra/azure-staging` avant le changement de base de #69.
2. Changer la base de #69 vers `main` ; attendre ses checks ; approbation ;
   merge commit.
3. Changer la base de #70 vers `main` ; attendre les 17 checks ; approbation ;
   merge commit.
4. Verifier sur le nouveau SHA de main les 6 workflows `push` et les 16 jobs
   (meme logique que security-gates). Aucun lancement du CD si un job manque.
5. Verifier que les 3 variables staging existent (noms seulement).
6. Avec accord et fenetre de test definie : demarrer la VM, verifier
   PowerState running, sante des conteneurs et volume `cowork-staging_pgdata`.
   Puis, depuis le poste admin (conteneur Terraform/az), envoyer les versions
   du depot (ces deux scripts ne sont pas transferes par le CD) :
   - `az vm run-command invoke -g rg-cowork-staging -n vm-cowork-staging
     --command-id RunShellScript --scripts @infra/azure/deploy/backup-staging.sh`
     -> marqueur `STAGING_BACKUP_SUCCESS`, noter `Backup directory`.
   - meme commande avec `--scripts @infra/azure/deploy/verify-restore.sh
     --parameters <backup-directory>` -> marqueur `RESTORE_VERIFICATION_SUCCESS`.
   Ne pas lancer le CD sans ces deux marqueurs.
7. Actions > Secure CD > Run workflow sur `main`. Noter SHA et run ID.
   Approuver publish-acr puis deploy-azure par un reviewer autre que
   l'auteur du run.
8. Controler les marqueurs : ALL_VALIDATED_IMAGES_PUBLISHED,
   CD_TRANSFER_SUCCESS, CD_AZURE_DEPLOYMENT_SUCCESS, les 5 marqueurs de
   post-tests et ALL_AZURE_POST_DEPLOYMENT_TESTS_PASSED.
9. En cas d'echec : arret, diagnostic du job, aucun affaiblissement de gate.
   Un refus 403 ACR sera traite par un ajustement minimal limite a l'ACR,
   apres accord.
10. Desallouer la VM apres les tests, avec accord.

## 4. Checklist de cloture (conditions cumulatives)

| # | Condition | Etat |
|---|---|---|
| 1 | PR #68, #69, #70 approuvees et fusionnees ; main a jour | En attente |
| 2 | 16 jobs obligatoires verts sur le SHA exact de main | En attente (terraform.yml absent de main) |
| 3 | terraform apply OIDC (plan frais relu) | Valide le 26/12 (`azure-oidc-apply-verification.txt`) |
| 4 | Variables staging + reviewer confirmes | Reviewer confirme ; variables en attente de l'admin |
| 5 | Premier Secure CD : 5 jobs verts | En attente |
| 6 | Trois images deployees par digest ACR | En attente (CD) |
| 7 | Post-tests Azure (5 marqueurs + ALL_AZURE_POST_DEPLOYMENT_TESTS_PASSED) | En attente (CD) |
| 8 | Donnees PostgreSQL et PKI conservees | En attente (CD) |
| 9 | Test metier avec authentification Role A | En attente Role A |
| 10 | Aucun secret dans les diffs ; preuves relues | Valide pour ce lot (Gitleaks avant push) |
| 11 | Etat Terraform sain | Valide (aucun drift sur 13 ressources) |
| 12 | Diagrammes et matrice OWASP remis | Ecrits ; remise au Role A en attente |
| 13 | VM desallouee apres tests | Valide a ce jour (deallocated) |

## 4 bis. Audit final du 26/12 (lecture seule cote Azure)

| Exigence (cahier des charges) | Constat | Action |
|---|---|---|
| Base : cloud, schema, Dockerfile, Compose | Conforme ; FROM des 3 images par digest | - |
| Base : npm audit, OSV, Trivy, gates | Conforme en CI (17/17) | CD reel en attente |
| Base : IaC + SBOM CycloneDX | Conforme (`sbom.md`, artefact CI) | - |
| Base : vuln/* dependance vulnerable | Conforme (lodash avant/apres, non fusionne) | - |
| P1 : secrets hors code/image/state | `.gitignore` et `.dockerignore` couvrent .env, cles, tfstate, tfvars, tfplan, backend.hcl ; Gitleaks 0 | - |
| P1 : state distant chiffre | Conforme (cle partagee desactivee, double chiffrement) | - |
| P1 : architectures app + cloud | Diagrammes Azure a jour | Flux auth/paiement a valider par A |
| P2 : resume des gates | Resumes presents dans chaque workflow | Run CD reel en attente |
| P2 : PostgreSQL moindre privilege, pas de carte | `payments` sans donnee de carte ; UPDATE/DELETE refuses sur qr_scans ; pas de DEFAULT PRIVILEGES : nouvelle table inaccessible sans GRANT explicite | Informer B pour les migrations |
| P2 : HTTPS TLS 1.2+, HSTS | Conforme ; port 80 ferme | Accord enseignant sur l'absence de redirection |
| P2 : npm ci --ignore-scripts | 6/6 occurrences conformes | - |
| P3 : non-root, RO | Conforme ; rootfs DB en ecriture justifie | - |
| Restauration PostgreSQL (passation p. 4) | **Oubli** : sauvegarde jamais restauree | **Corrige** : `verify-restore.sh` + comptages dans `backup-staging.sh`, teste en local |
| Coherence comptages / dump | **Defaut** : comptages pris apres le dump, dans une autre transaction | **Corrige** : instantane exporte partage par les comptages et `pg_dump --snapshot` ; teste avec ecritures concurrentes (177 -> 227 lignes pendant la sauvegarde, 188 au dump et a la restauration) |
| Correctif concurrence role B (e5c0926) | Integre par merge commit (SHA conserve) | 8 executions sur bases neuves ; mecanisme 40P01 reproduit sans verrou, 0 avec verrou (`azure-integration.md` section 14) |
| DATABASE_SSL sur Azure | `true`, CA `/etc/postgresql-ca/ca.crt` (configuration versionnee) | Valeur effective verifiee par `test-postgresql-tls.sh` au CD |
| Archive de configuration | **Oubli** : `start-postgresql-nonroot.sh` (entrypoint Azure reel) absent | **Corrige** dans `backup-staging.sh` |
| Taille du script Run Command | Transfert ~11,5 Ko pour une limite de 256 Ko | - |
| Marqueurs CD | Exiges sur ligne exacte ; Run Command ne propage pas le code retour, l'absence du marqueur bloque | - |
| Retention artefacts | CD : rapports 14 j, images 1 j ; autres workflows : defaut GitHub | - |

Test local de la restauration (`azure-postgresql-restore-test.txt`) :
sauvegarde, restauration dans un conteneur jetable (`--network none`,
tmpfs, cap_drop ALL, aucun volume), comptages identiques, contraintes et
droits `cowork_app` verifies apres restauration, base source inchangee,
archive alteree et comptage faux rejetes. Derniere execution avec l'image
durcie `cowork-postgres` construite depuis le depot (USER 70:70, cap_drop ALL,
no-new-privileges) et des ecritures concurrentes pendant la sauvegarde.
Limite : image construite localement, pas le digest deploye dans l'ACR.
La verification sur Azure reste a executer avant le premier CD (etape 6).

## 5. Points ouverts

### 5.1 A traiter pour clore les exigences (dependent du premier CD ou de l'equipe)

- Sauvegarde + `verify-restore.sh` sur Azure avant le CD (etape 6).
- Droits AcrPush suffisants pour `az acr login` / `az acr repository show`
  a confirmer au premier CD ; ajustement limite a l'ACR si refus 403.
- HTTP/80 : port ferme, pas de redirection. Validation enseignant a obtenir.
- Valeur effective de `DATABASE_SSL` dans le conteneur API : verifiee par
  `test-postgresql-tls.sh` au premier CD.

### 5.2 Optimisations facultatives (documentees, non bloquantes)

| Amelioration | Risque residuel | Priorite |
|---|---|---|
| Rendre obligatoires sur main les 9 jobs non requis | Fusion possible sans ces jobs ; compense par security-gates au CD | Haute (admin) |
| Epingler par SHA les actions des autres workflows (`@v4`, `trivy-action@v0.36.0`) | Tag d'action modifiable en amont | Moyenne |
| Sauvegarde + verification de restauration automatisees dans le CD | Depend d'une etape manuelle | Moyenne |
| Copie des sauvegardes hors VM (Blob chiffre) | Perte du disque = perte des sauvegardes | Moyenne |
| Signature/provenance des images (cosign, attestation) | Integrite par digest, sans preuve d'origine | Moyenne |
| `parent_id` -> `user_assigned_identity_id` (AzureRM v5) | Aucun aujourd'hui ; casse en v5 | Basse |
| `infra/azure/Dockerfile` (outil local) FROM par digest | Outil local, non deploye | Basse |
| 2 avertissements shellcheck dans `dast.yml` (role D) | Qualite de script | Basse |
| Rotation des secrets et renouvellement des certificats | Pas de rotation automatique | Basse (staging) |
| Chiffrement at host de la VM | Disque gere deja chiffre par Azure | Basse |

### 5.3 Historique

- HTTP 500 du run CI #199 : cause probable (deadlock 40P01) reproduite et
  corrigee par e5c0926 ; non demontree pour ce run precis (SQLSTATE non capture).
