# Preuve du Terraform Security Gate

## Objectif

Démontrer le fonctionnement du contrôle de sécurité Terraform dans GitHub Actions, avec un exemple d'exécution bloquée et un exemple d'exécution réussie.

## 1. Exécution bloquée — PR #19

La capture du workflow `terraform.yml` montre une exécution sur la PR #19 (`demo/gate-bloquee`).

Résultats observés :
- La validation Terraform (`validate`) a réussi.
- Le job `gate-securite` a échoué.
- Le résumé indique : `Gate sécurisé Terraform : BLOQUÉE`.
- Trivy a détecté une mauvaise configuration de sévérité HIGH/CRITICAL.

Cette preuve montre qu'une configuration Terraform présentant un problème de sécurité peut bloquer le contrôle CI.

Captures :
- `terraform-gate-resume-echec-pr19.jpg`
- `terraform-gate-detail-echec-pr19.jpg`

## 2. Exécution réussie — PR #30

Une autre exécution du workflow `terraform.yml`, sur la PR #30 (`infra/backend-etat`), montre :
- La validation Terraform réussie.
- Le job `gate-securite` réussi.
- Le workflow terminé avec le statut `Success`.

Capture :
- `terraform-gate-succes-pr30.jpg`

Cette exécution constitue un exemple distinct de passage réussi du Terraform Security Gate. Elle ne représente pas directement une correction de la PR #19.

## Conclusion

Le Terraform Security Gate permet d'intégrer un contrôle de sécurité dans le pipeline CI :
- Une mauvaise configuration détectée peut bloquer le pipeline.
- Une configuration passant les contrôles permet au workflow de réussir.

## Limites de la preuve

Ces captures documentent des exécutions GitHub Actions. Elles ne démontrent pas qu'un déploiement Terraform a été effectué sur AWS.
