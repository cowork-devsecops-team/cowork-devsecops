# CoWork - Pipeline CD securise

## 1. Objectif

Mettre en place un pipeline de deploiement conditionne
par la reussite des controles de securite.

Aucun deploiement ne doit etre autorise lorsque les
controles obligatoires sont absents, incomplets ou en echec.

## 2. Environnement

- Date : 24 decembre 2026.
- Branche : ci/secure-cd.
- Pull Request : #55.
- Commit de validation : c49235f.
- Pipeline : GitHub Actions.
- Infrastructure : Terraform et Docker Compose.
- Cible de validation : runner GitHub Actions ephemere.

## 3. Architecture du pipeline

Le workflow .github/workflows/cd.yml comporte trois jobs :

1. security-gates
2. build-and-scan
3. deploy-test

Chaque job depend de la reussite du job precedent.

Le workflow est declenche manuellement et refuse
les executions depuis une branche autre que main.

## 4. Security Gates

Le pipeline verifie les resultats des workflows
pour le commit exact a deployer.

| Workflow | Controles |
|---|---|
| CI | Lint, tests, secrets, OpenAPI |
| SAST | Semgrep, CodeQL |
| DAST | OWASP ZAP |
| secrets | Gitleaks |
| security-scans | npm audit, OSV, Trivy, SBOM, image-scan |
| terraform | Validation Terraform, gate IaC |

Les quinze jobs attendus doivent avoir reussi.

Un controle absent, en attente, ignore ou en echec
bloque la poursuite du pipeline.

Un resume GitHub Actions indique le motif du blocage.

La reussite d'un job ne signifie pas necessairement
l'absence de toutes les alertes de securite.

## 5. Construction et scan de l'image

- Construction Docker depuis le commit exact.
- Identification de l'image par le SHA Git.
- Scan Trivy des vulnerabilites HIGH et CRITICAL.
- Blocage en cas de vulnerabilite HIGH ou CRITICAL.
- Publication du rapport JSON.
- Export de l'image apres reussite du scan.
- Calcul du checksum SHA-256 de l'archive.
- Verification du checksum avant chargement.

Le checksum controle l'integrite de l'archive.
Il ne constitue pas une signature cryptographique de l'image.

## 6. Deploiement de validation

Le job deploy-test est concu pour :

- Charger l'image precedemment scannee.
- Generer des secrets temporaires aleatoires.
- Masquer les secrets dans GitHub Actions.
- Demarrer PostgreSQL et l'API avec Docker Compose.
- Verifier le endpoint /health.
- Verifier la protection du endpoint /metrics.
- Nettoyer les conteneurs et volumes de test.

Les resultats attendus pour /metrics sont :

| Requete | Code HTTP attendu |
|---|---|
| Sans token | 401 |
| Token incorrect | 401 |
| Token valide | 200 |

Ces etapes restent a executer dans le workflow CD complet.

## 7. Durcissement Terraform

Les modifications incluent :

- Protection prevent_destroy du bucket Terraform.
- Protection prevent_destroy des cles KMS.
- Preparation de l'authentification GitHub Actions par OIDC.
- Roles IAM distincts pour Terraform et le deploiement.
- Permissions ciblees pour le backend Terraform.
- Permissions ECR et SSM pour le deploiement.
- Validation du bootstrap Terraform dans la CI.

Les roles IAM et la configuration OIDC sont prepares,
mais leur fonctionnement sur AWS n'a pas ete teste.

Le role Terraform ne dispose pas encore de toutes
les permissions necessaires au provisionnement AWS.

## 8. Incident Gitleaks et correction

### Detection initiale

Le commit initial dc733ef contenait une valeur fictive
de token Bearer dans un test negatif du endpoint /metrics.

Gitleaks 8.21.2 a detecte cette valeur avec la regle :

    curl-auth-header

Le controle de securite a echoue.

La valeur detectee etait un token de test fictif,
et non un secret de production.

### Correction

Le token incorrect utilise pour le test est maintenant
genere dynamiquement avec OpenSSL.

Aucune exception Gitleaks n'a ete ajoutee.
Aucune regle de detection n'a ete desactivee.

Le test negatif du endpoint /metrics est conserve.

### Validation apres correction

- Commit corrige : c49235f.
- Actionlint : PASS.
- Gitleaks local : PASS.
- Nombre de fuites detectees : 0.
- Checks GitHub de la PR #55 apres correction : 16/16 reussis.

Preuve :

[Gitleaks apres correction](gitleaks-cd-apres-correction.jpg)

Cette detection demontre le fonctionnement du controle
de secrets, mais pas encore le blocage du workflow CD
complet lors de son execution.

## 9. Validations deja realisees

| Controle | Resultat |
|---|---|
| Syntaxe du workflow avec Actionlint | PASS |
| Syntaxe Bash du script deploy.sh | PASS |
| Terraform fmt | PASS |
| Terraform validate | PASS |
| Validation du bootstrap Terraform | PASS |
| Scan Trivy IaC HIGH et CRITICAL | PASS |
| Construction Docker locale | PASS |
| Gitleaks apres correction | PASS |
| Checks PR #55 au commit c49235f | PASS |

## 10. Validations restantes

- [ ] Approbation et fusion de la PR #55.
- [ ] Execution du workflow CD depuis main.
- [ ] Demonstration du blocage par les security gates.
- [ ] Demonstration du deploiement de validation reussi.
- [ ] Publication des captures du workflow CD execute.

## 11. Limites

Le workflow CD complet n'a pas encore ete execute.

La validation locale et les checks de Pull Request
ne constituent pas une preuve de deploiement CD reussi.

Aucun compte AWS n'est disponible pour le projet.

Terraform apply, OIDC AWS, ECR, SSM et Secrets Manager
n'ont donc pas ete valides sur une infrastructure reelle.

La cible actuelle du CD est un environnement de test
ephemere sur GitHub Actions, et non un staging AWS permanent.

Le workflow CD ne couvre pas encore la validation combinee
HTTPS et PostgreSQL TLS documentee dans la PR #58.

La signature des images, le scan de l'image PostgreSQL
et le durcissement IAM complementaire restent des
ameliorations possibles.

## 12. Conclusion

Le pipeline CD securise est implemente et ses controles
statiques ont ete valides.

La correction Gitleaks conserve les controles de securite
sans introduire d'exception ni de secret statique.

La validation operationnelle du CD reste conditionnee
par la fusion de la PR #55 et son execution depuis main.
