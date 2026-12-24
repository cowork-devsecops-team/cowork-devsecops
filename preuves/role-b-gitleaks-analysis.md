# Analyse Gitleaks et Secrets Scan — Role B

Cette note distingue les deux scanners et leurs résultats sur les révisions
historiques consultées. Les valeurs détectées, tokens et clés ne sont pas
reproduits.

## Résultats par révision

| Révision | Job CI `secrets-scan` | Workflow Gitleaks | Exécutions |
|---|---|---|---|
| Ancienne tête `74ca513972845f909a274745c7fc8cf4110d09e4` | Échec | Échec | [CI run 51219177124](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219177124), [Gitleaks run 51219176930](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219176930) |
| Tête de la livraison principale `e24a0aa30725e221107a75db186100ccc074b174` | Échec | Échec | [CI run 51648819364](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819364), [Gitleaks run 51648819359](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819359) |
| Tête complémentaire `f1c74f3f826fecbda3fcb84998deecba72334232` | Échec | Échec | [CI run 51653939696](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939696), [Gitleaks run 51653939531](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939531) |
| Tête publiée actuelle `5b6d4e03c69bfb91b3d0abbc2a33a313add095e0` | Échec | Échec | [CI run 51656661801](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661801), [Gitleaks run 51656661883](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661883) |

Les rapports Gitleaks des deux révisions ont les mêmes deux détections de
règle `jwt`, chacune à la ligne 1 :

| Fichier signalé | Commit historique associé |
|---|---|
| `preuves/auth/step2/sqli-before.txt` | `59f15e8caeb35bb6b0a00e3ad3c3ca1127e0a82a` |
| `preuves/auth/step3/jwt-response-before.txt` | `569fc9710d90941d5e7e9c818ecccc4e1b0eb7d8` |

Gitleaks a produit ces détections dans ses rapports. Le job CI
`secrets-scan` a échoué séparément; ses journaux n'ont pas servi à inférer
des fichiers ou des valeurs supplémentaires. Une détection de format JWT ne
confirme pas à elle seule que la clé est réelle, partagée, encore valide ou
exploitable. Une expiration éventuelle ne suffit pas à démontrer
l'innocuité d'une exposition.

Sur les têtes `f1c74f3` et `5b6d4e0`, les deux checks secrets échouent encore.
Le statut confirme que le problème n'est pas résolu par la séparation
documentaire; aucune nouvelle détection ni valeur n'est déduite des seuls
statuts d'échec.

## Confirmation attendue de Mohamed et suites conditionnelles

La nature, le propriétaire et le périmètre de la clé restent à confirmer par
Mohamed. Aucune clé ni aucun token n'a été révoqué ou modifié.

- **Clé de démonstration jetable confirmée :** documenter sa provenance, son
  usage limité à la démonstration, son caractère unique et la confirmation
  qu'elle n'a pas été partagée ou utilisée ailleurs. Aucune rotation d'une
  clé réelle n'est alors nécessaire; désactiver ou détruire la clé de
  démonstration selon son propriétaire, tout en conservant les preuves
  historiques.
- **Clé réelle ou partagée confirmée :** recommander la révocation des tokens
  concernés, la rotation de la clé, l'invalidation des sessions/tokens
  associés et la vérification des journaux d'accès.
- **Nature incertaine :** ne pas supposer que la clé est jetable ni que
  l'expiration rend les tokens inoffensifs. Traiter le risque comme potentiellement
  réel pour l'analyse; attendre la confirmation de Mohamed avant toute action
  sur les clés ou les tokens.
