# Preuve de reproduction des vulnérabilités Trivy

## Contexte du test

La reproduction locale a été effectuée à partir du commit vulnérable suivant :

- Commit complet : `4496d4c0c5afdfc04313289203919d7b81a774b7`
- Message du commit : `vuln: ajouter une dependance vulnerable (demo, ne pas merger)`
- Vérification : `package.json` du commit confirme `lodash@4.17.15`.

## Résultats du scan Trivy

Le scan local a identifié quatre vulnérabilités de sévérité HIGH dans la dépendance `lodash@4.17.15`.

| Identifiant | Version corrigée | Sévérité |
|---|---|---|
| CVE-2020-8203 | 4.17.19 | HIGH |
| CVE-2021-23337 | 4.17.21 | HIGH |
| CVE-2026-4800 | 4.18.0 | HIGH |
| NSWG-ECO-516 | >=4.17.19 | HIGH |

## Fichiers de preuve

- `trivy-reproduction.json` : rapport JSON du scan local.
- `dependance-avant-trivy.png.jpg` : capture du résultat avant correction.
- `dependance-apres-trivy.png.jpg` : capture après correction.

## Limite de la preuve

Cette reproduction locale confirme les vulnérabilités détectées sur le commit vulnérable. Elle est distincte du rapport original GitHub Actions : les logs de ce dernier confirment l'échec du scan, mais ne fournissent pas les identifiants CVE détaillés.