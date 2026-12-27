# Bootstrap Terraform Azure - CoWork

## 1. Objectif

Mettre en place un backend Terraform distant et securise
pour le deploiement du staging CoWork sur Microsoft Azure.

## 2. Environnement technique

- Region : Spain Central.
- Terraform : 1.10.5.
- Provider AzureRM : 4.81.0.
- Azure CLI : 2.94.1.
- Execution locale via Docker.
- Authentification Microsoft Entra ID.

## 3. Maitrise des couts

- Budget mensuel : 50 USD.
- Alertes de consommation : 50 %, 80 % et 100 %.
- Le budget constitue une alerte et non un plafond bloquant.
- Aucune VM staging deployee pendant le bootstrap.

Preuves :
- [Budget Azure](azure-budget-created.jpg)
- [Alertes budgetaires](azure-budget-alerts.jpg)

## 4. Ressources Terraform deployees

- Resource Group dedie au Terraform State.
- Storage Account Standard LRS.
- Conteneur Blob prive tfstate.
- Attribution du role Storage Blob Data Contributor.

Resultat : 4 ressources ajoutees, 0 modifiee, 0 detruite.

Preuves :
- [Terraform plan](azure-bootstrap-plan.jpg)
- [Terraform apply](azure-bootstrap-apply.jpg)

## 5. Mesures de securite

- HTTPS obligatoire.
- TLS 1.2 minimum.
- Acces public aux blobs interdit.
- Authentification par Shared Key desactivee.
- Authentification OAuth privilegiee.
- Pare-feu avec refus par defaut et IP autorisee.
- Exception reseau AzureServices configuree.
- Chiffrement supplementaire de l'infrastructure.
- Versionnement des blobs active.
- Soft Delete des blobs et conteneurs : 14 jours.
- Protection Terraform prevent_destroy.
- Acces au conteneur via Entra ID et RBAC.

Preuves :
- [Securite du stockage](azure-bootstrap-storage-security.jpg)
- [Versionnement et retention](azure-bootstrap-blob-protection.jpg)
- [Acces authentifie](azure-bootstrap-rbac-access.jpg)

## 6. Validation et Security Gate

Terraform fmt et validate executes avec succes.

Le scan Trivy a permis d'identifier puis de corriger
les problemes de configuration reseau du stockage.

Resultat final : aucune finding HIGH ou CRITICAL
dans le scan de configuration du bootstrap.

Preuves :
- [Validation Terraform](azure-bootstrap-validate-final.jpg)
- [Trivy intermediaire](azure-bootstrap-trivy-intermediaire.jpg)
- [Trivy final](azure-bootstrap-trivy-apres.jpg)

## 7. Backend Terraform distant

Backend AzureRM configure avec authentification Entra ID.

Le state du staging est stocke dans le conteneur tfstate
avec la cle staging/terraform.tfstate.

Preuves :
- [Initialisation du backend](azure-backend-init.jpg)
- [Test d'ecriture](azure-backend-test-apply.jpg)
- [State distant](azure-backend-remote-state.jpg)

## 8. Test du verrouillage concurrent

Une ressource Terraform temporaire a permis de tester
le mecanisme de verrouillage du state distant.

Resultats :
- Acquisition du verrou : succes.
- Operation concurrente : bloquee.
- Code de sortie concurrent : 1, attendu.
- Operation principale : succes.
- Liberation automatique du verrou : succes.

Preuves :
- [Verrou actif](azure-backend-lock-active.jpg)
- [Operation concurrente bloquee](azure-backend-lock-blocked.jpg)
- [Application reussie](azure-backend-lock-apply-success.jpg)
- [Verrou libere](azure-backend-lock-released.jpg)

## 9. Nettoyage

La ressource temporaire terraform_data.backend_test
a ete supprimee apres les tests.

Le state staging est vide et le plan final indique
No changes avec un code de sortie 0.

Les ressources Azure du bootstrap sont conservees.

Preuve :
- [State propre](azure-backend-clean-state.jpg)

## 10. Protection du state local

Le state du bootstrap est exclu de Git.

Une sauvegarde hors depot a ete creee avec 7-Zip,
chiffrement AES-256 et protection par mot de passe.

L'integrite de l'archive a ete validee via 7-Zip.

Limites :
- Le disque local Windows n'est pas chiffre.
- La sauvegarde est actuellement sur le meme disque.
- Une seconde copie chiffree sur un support distinct
  est recommandee.
- Le backend restreint par IP necessite une strategie
  adaptee pour les futurs runners CI/CD.

Aucun state, mot de passe ou fichier de configuration
locale sensible ne doit etre publie sur GitHub.

## 11. Conclusion

Le bootstrap Azure est operationnel et valide.

Le backend distant, le stockage securise et le
verrouillage Terraform ont ete testes avec succes.

La prochaine phase concerne le deploiement de
l'infrastructure staging et l'integration CI/CD Azure.