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
| Tête publiée `9c2a4d9fea39e0e8b73b0a88587b030ac7429cd4` | Échec | Échec | [CI run 51660574890](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574890), [Gitleaks run 51660574422](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574422) |
| Tête publiée actuelle `2ca5f5b680aaa04b4fd2176378f0ad4b996a006b` | Échec | Échec | [CI run 51670324786](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324786), [Gitleaks run 51670324776](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324776) |

Les rapports Gitleaks des deux révisions ont les mêmes deux détections de
règle `jwt`, chacune à la ligne 1 :

| Fichier signalé | Commit historique associé |
|---|---|
| `preuves/auth/step2/sqli-before.txt` | `59f15e8caeb35bb6b0a00e3ad3c3ca1127e0a82a` |
| `preuves/auth/step3/jwt-response-before.txt` | `569fc9710d90941d5e7e9c818ecccc4e1b0eb7d8` |

Gitleaks et `secrets-scan` ont tous deux signalé ces deux chemins avec la règle
`jwt`, ligne 1, sur les exécutions aux têtes `9c2a4d9` et `2ca5f5b`. Les
résultats sont identiques d'une exécution à l'autre par chemin, règle et
ligne. Une détection de format JWT ne confirme pas à elle seule que la clé
est réelle, partagée, encore valide ou exploitable. Une expiration éventuelle
ne suffit pas à démontrer l'innocuité d'une exposition.

### Détail vérifié sur la tête `2ca5f5b`

- Le rapport Gitleaks attribue le finding Step 2 au commit
  `59f15e8caeb35bb6b0a00e3ad3c3ca1127e0a82a`; le journal `secrets-scan`
  attribue le même chemin/règle/ligne à `9b289abdfddd99796394324d9e89f1040d007825`.
- L'historique du chemin Step 2 identifie `59f15e8` comme son commit
  d'introduction sur `origin/vuln/step2-sqli-validation`. Le commit
  `9b289ab` est un merge de métriques et son arbre ne contient pas ce fichier;
  l'attribution de `secrets-scan` est donc incohérente avec l'historique du
  chemin. La même différence d'attribution apparaît dans le run précédent
  (`9c2a4d9`).
- Pour Step 3, les deux scanners attribuent le finding à
  `569fc9710d90941d5e7e9c818ecccc4e1b0eb7d8`, sur
  `origin/vuln/step3-xss-jwt`.
- Les deux fichiers sont absents des arbres de la base de la PR #61
  (`e24a0aa30725e221107a75db186100ccc074b174`) et de sa tête `2ca5f5b`.
  Le commit `2ca5f5b` ne modifie aucun des deux chemins. Les rapports ne
  permettent pas de conclure que les valeurs sont inoffensives ou révoquées.

Les deux checks secrets échouent encore sur `2ca5f5b`. Aucune branche de
démonstration, preuve historique, workflow ou configuration scanner n'a été
modifié pour cette analyse.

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
