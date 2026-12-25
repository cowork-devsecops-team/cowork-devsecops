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
| PR #70 apres push (78f9363) | 17/17 checks verts, dont tests-integration et dast-zap avec --ignore-scripts |
| Variables staging | Non verifiables sans droit admin |
| VM vm-cowork-staging | VM deallocated |
| Identite OIDC Azure | Non creee ; plan frais 5 ajouts / 0 / 0 |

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

> Bonjour, pour activer le Secure CD du Role C, merci de :
>
> 1. Confirmer dans Settings > Environments > staging :
>    - Deployment branches : uniquement `main` ;
>    - Required reviewers : au moins un reviewer disponible (autre que
>      l'auteur du run si possible), "Prevent self-review" active si possible.
> 2. Apres le `terraform apply` OIDC, creer dans l'environnement staging
>    (Variables, pas Secrets) : `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`,
>    `AZURE_SUBSCRIPTION_ID`. Je transmettrai les valeurs en prive.
>    Aucun client secret Azure n'est necessaire.
> 3. Confirmer la protection de `main` : PR obligatoire, au moins une
>    approbation, checks obligatoires, pas de force-push ni de bypass.
> 4. M'envoyer une capture de la page staging (regles + noms des variables,
>    sans valeurs).

## 4. Checklist de cloture (conditions cumulatives)

| # | Condition | Etat |
|---|---|---|
| 1 | PR #68, #69, #70 approuvees et fusionnees ; main a jour | En attente |
| 2 | 16 jobs obligatoires verts sur le SHA exact de main | En attente (terraform.yml absent de main) |
| 3 | terraform apply OIDC (plan frais relu) | En attente d'accord |
| 4 | Variables staging + reviewer confirmes | Reviewer confirme ; variables en attente (apres apply) |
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
