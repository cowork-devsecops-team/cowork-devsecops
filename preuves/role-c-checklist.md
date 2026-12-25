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
   PowerState running, sante des conteneurs, volume `cowork-staging_pgdata`,
   sauvegarde PostgreSQL (`backup-staging.sh`) et digests actuels.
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

## 5. Points ouverts hors chemin critique

- HTTP/80 : port ferme, pas de redirection. Validation enseignant a obtenir.
- Actions des autres workflows encore referencees par tag (`@v4`).
- `infra/azure/Dockerfile` (outil local Terraform/az) : FROM par tag, non deploye.
- Droits AcrPush suffisants pour `az acr login` / `az acr repository show` a
  confirmer au premier CD.
- Restauration complete PostgreSQL jamais testee.
- Cause racine du HTTP 500 du run CI #199 non identifiee.
