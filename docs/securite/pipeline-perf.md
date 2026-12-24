# Durées de la pipeline et limites de mesure

## Exécution GitHub disponible

Mesures de la PR #42, tête `74ca513972845f909a274745c7fc8cf4110d09e4`,
exécutées le 23 décembre 2026. Les workflows se chevauchent; ces durées ne
s'additionnent donc pas en une durée totale séquentielle. Elles précèdent les
modifications locales de pinning des scanners et l'ajout du job
`tests-integration`.

| Workflow / job | Durée | Résultat observé | Exécution |
|---|---:|---|---|
| CI / `lint` | 47 s | succès | [51219177124](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219177124) |
| CI / `tests` | 75 s | succès | [51219177124](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219177124) |
| CI / `openapi-valide` | 8 s | succès | [51219177124](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219177124) |
| CI / `secrets-scan` | 8 s | échec | [51219177124](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219177124) |
| SAST / `sast-semgrep` | 25 s | succès | [51219176928](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219176928) |
| SAST / `sast-codeql` | 53 s | succès | [51219176928](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219176928) |
| Secrets / `gitleaks` | 9 s | échec | [51219176930](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219176930) |
| Security scans / `npm-audit` | 49 s | succès | [51219176911](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219176911) |
| Security scans / `sbom` | 22 s | succès | [51219176911](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219176911) |
| Security scans / `osv-scanner` | 19 s | succès | [51219176911](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219176911) |
| Security scans / `trivy` | 31 s | succès | [51219176911](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51219176911) |

Les deux gates de secrets ont signalé des valeurs au format JWT dans des
preuves historiques. Leurs contenus ne sont pas reproduits ici. La lecture
des journaux confirme le type de détection, mais ne suffit pas à établir que
les valeurs étaient inoffensives ou révoquées; aucune exclusion ni suppression
de preuve n'est appliquée sans accord du propriétaire.

## Mesures locales du commit backend

Mesures effectuées dans le worktree sur le code du commit local
`606d761329cd6bf24761d96dcdc290268fe3ed81`. Les durées incluent le temps
observé par PowerShell; pour l'intégration, elles incluent le démarrage et le
nettoyage du conteneur PostgreSQL 16.

| Commande | Durée observée | Résultat |
|---|---:|---|
| `npm test` | 8,9 s | 192 tests réussis; 12 tests d'intégration ignorés par cette suite |
| `npm run test:integration` | 14,2 s au total | 12 tests PostgreSQL réussis; 1,7 s dans Jest, reste du temps pour le cycle du conteneur |
| `npm run lint` | 3,7 s | réussi |
| `npm run build` | 2,8 s | réussi |
| Validation OpenAPI | 1,6 s | `openapi.yaml` valide |
| `npm audit --omit=dev --audit-level=moderate` | 1,6 s | 0 vulnérabilité de production |
| Tests Semgrep + scan complet | 70,2 s | 2/2 tests de règles réussis; 93 règles sur 86 fichiers; 0 finding |

Le scan Semgrep s'est terminé avec succès, mais le conteneur a signalé qu'il ne
pouvait pas lire le pointeur `.git` du worktree pour configurer `safe.directory`.
Le scan a néanmoins couvert les fichiers suivis et les règles, sans baseline
Git. Gitleaks et CodeQL CLI ne sont pas installés localement. Les sommes SHA-256
des deux binaires Gitleaks épinglés dans les workflows correspondent aux
archives officielles vérifiées.

`npm audit --audit-level=moderate` complet retourne 26 vulnérabilités modérées
dans les dépendances de développement (chaîne `glob` / `minimatch`); le gate
production, plus strictement limité à `--omit=dev`, retourne zéro. Le contrôle
complet reste explicitement non bloquant dans le workflow CI; le corriger
demanderait une mise à niveau ciblée, et non le `--force` proposé par npm qui
changerait la version de Jest.

Le run GitHub cité ci-dessus précède l'ajout du job `tests-integration`; le
job est présent dans le workflow actuel, mais le commit local n'a pas de run
GitHub Actions. Aucun workflow distant n'a été déclenché pour cette mesure.

## Comparaison avec / sans IA

Aucune paire de runs comparables n'identifie une exécution « avec IA » et une
exécution « sans IA » sur le même commit, les mêmes runners et la même
configuration. Les durées des jobs mesurent le travail des runners, pas le
temps de développement ou de revue assisté par IA. Une différence d'impact
IA ne peut donc pas être calculée à partir des données disponibles.

Le commit `606d761` et les modifications locales OpenAPI/CI ne sont pas
publiés sur GitHub. Les durées CI ci-dessus sont celles de l'ancien SHA
`74ca513`; elles ne valident pas cette révision locale.
