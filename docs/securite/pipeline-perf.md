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

Le commit `606d761` a depuis été publié dans la PR #59. Les mesures
historiques ci-dessus restent celles de l'ancien SHA `74ca513` et ne valident
pas la tête de la PR (`e24a0aa`).

## Exécution GitHub de la PR #59

La PR #59 (`integration/role-b-delivery` vers `integration/role-b-main`) a
été vérifiée sur le SHA `e24a0aa30725e221107a75db186100ccc074b174`. Les
durées ci-dessous sont celles des jobs GitHub Actions réellement observés.
Les workflows s'exécutent en parallèle : leurs durées ne s'additionnent pas.

| Workflow / job | Durée | Résultat observé | Exécution |
|---|---:|---|---|
| CI / `lint` | 65 s | succès | [51648819364](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819364) |
| CI / `tests` | 85 s | succès | [51648819364](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819364) |
| CI / `tests-integration` | 72 s | succès | [51648819364](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819364) |
| CI / `openapi-valide` | 7 s | succès | [51648819364](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819364) |
| CI / `secrets-scan` | 9 s | échec | [51648819364](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819364) |
| SAST / `sast-semgrep` | 27 s | succès | [51648819300](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819300) |
| SAST / `sast-codeql` | 46 s | succès | [51648819300](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819300) |
| Secrets / `gitleaks` | 6 s | échec | [51648819359](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819359) |
| Security scans / `npm-audit` | 60 s | succès | [51648819271](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819271) |
| Security scans / `sbom` | 13 s | succès | [51648819271](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819271) |
| Security scans / `osv-scanner` | 20 s | succès | [51648819271](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819271) |
| Security scans / `trivy` | 25 s | succès | [51648819271](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51648819271) |

Ces résultats GitHub concernent `e24a0aa`, pas les mises à jour locales de
dépendances décrites dans le rapport de suivi. Le job `npm-audit` réussi ne
signifie pas que l'audit complet des dépendances de développement est vide :
le contrôle bloquant de production est limité à `--omit=dev`.

## Mesures locales après mise à jour ciblée

Mesures réalisées localement sur la branche non publiée
`integration/role-b-followups`, basée sur `e24a0aa`, après mise à jour
semver-compatible d'ESLint, TypeScript-ESLint, `glob` et
`babel-plugin-istanbul`. Le temps d'intégration
comprend le démarrage et le nettoyage du conteneur PostgreSQL 16.

| Commande | Durée observée | Résultat |
|---|---:|---|
| `npm test` | 10,8 s | 192 réussis; 12 tests d'intégration ignorés par cette suite |
| `npm run test:integration` | 28,3 s au total | 12 tests réussis sur PostgreSQL 16; 2,7 s dans Jest |
| `npm run lint` | 9,6 s | réussi |
| `npm run build` | 17,1 s | réussi |
| Validation OpenAPI du workflow CI | non chronométrée | `openapi.yaml` valide |
| `npm audit` | non chronométré | code 1; 18 vulnérabilités modérées, toutes dans l'arbre de développement |
| `npm audit --omit=dev --audit-level=moderate` | non chronométré | 0 vulnérabilité |

`git diff --check` passe. Gitleaks, Semgrep et CodeQL CLI ne sont pas
installés sur l'hôte; le scan Semgrep en conteneur décrit plus haut porte sur
la mesure historique, pas sur cette révision de suivi. Les statuts GitHub
ci-dessus sont rapportés séparément et ne sont pas présentés comme des scans
locaux de cette révision.

## Protocole reproductible pour l'impact de l'IA

Aucune paire de mesures « avec IA / sans IA » n'est disponible. Pour mesurer
la durée d'exécution de la pipeline, fixer le SHA, le workflow, les commandes,
le type de runner et les caches; effectuer au moins cinq runs par condition
et comparer les mêmes jobs, en alternant l'ordre des runs. À SHA et
configuration identiques, l'usage de l'IA pendant le développement ne change
pas l'exécution CI : ces runs mesurent seulement la variabilité des runners,
pas un gain IA.

Pour mesurer le temps de développement assisté, constituer des tâches
comparables, partir du même commit et du même environnement, définir à
l'avance le critère de fin (tests passants et revue prête), puis enregistrer
le temps actif et le temps écoulé pour des tâches avec et sans IA. Comparer
des groupes de tâches appariés et rapporter leur dispersion. Aucun temps de
développement par condition ni groupe comparable n'est actuellement
disponible; aucun gain IA n'est calculé.

## Exécution GitHub de la PR #61

Mesures des checks GitHub sur la tête complémentaire
`f1c74f3f826fecbda3fcb84998deecba72334232`, exécutés le 24 décembre 2026.
Les durées sont celles affichées par GitHub; les workflows s'exécutent en
parallèle et ne s'additionnent pas.

| Workflow / job | Durée | Résultat observé | Exécution |
|---|---:|---|---|
| CI / `lint` | 15 s | succès | [51653939696](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939696) |
| CI / `tests` | 28 s | succès | [51653939696](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939696) |
| CI / `tests-integration` | 35 s | succès | [51653939696](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939696) |
| CI / `openapi-valide` | 7 s | succès | [51653939696](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939696) |
| CI / `secrets-scan` | 5 s | échec | [51653939696](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939696) |
| SAST / `sast-semgrep` | 27 s | succès | [51653939501](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939501) |
| SAST / `sast-codeql` | 45 s | succès | [51653939501](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939501) |
| Secrets / `gitleaks` | 9 s | échec | [51653939531](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939531) |
| Security scans / `npm-audit` | 16 s | succès (`--omit=dev`) | [51653939644](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939644) |
| Security scans / `sbom` | 18 s | succès | [51653939644](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939644) |
| Security scans / `osv-scanner` | 15 s | succès | [51653939644](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939644) |
| Security scans / `trivy` | 26 s | succès | [51653939644](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51653939644) |

Ces exécutions valident les checks CI sur cette révision, mais ne forment pas
une comparaison contrôlée avec `e24a0aa` ou avec une exécution sans IA. Les
résultats des checks secrets restent en échec; les succès `npm-audit` couvrent
uniquement l'arbre de production.

## Vérification après publication des six commits de la PR #61

Mesures des checks GitHub sur le HEAD publié `5b6d4e03c69bfb91b3d0abbc2a33a313add095e0`,
le 24 décembre 2026. Les workflows s'exécutent en parallèle.

| Workflow / job | Durée | Résultat observé | Exécution |
|---|---:|---|---|
| CI / `lint` | 15 s | succès | [51656661801](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661801) |
| CI / `tests` | 32 s | succès | [51656661801](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661801) |
| CI / `tests-integration` | 33 s | succès | [51656661801](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661801) |
| CI / `openapi-valide` | 14 s | succès | [51656661801](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661801) |
| CI / `secrets-scan` | 5 s | échec | [51656661801](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661801) |
| SAST / `sast-semgrep` | 23 s | succès | [51656661828](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661828) |
| SAST / `sast-codeql` | 59 s | succès | [51656661828](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661828) |
| Secrets / `gitleaks` | 6 s | échec | [51656661883](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661883) |
| Security scans / `npm-audit` | 16 s | succès (`--omit=dev`) | [51656661811](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661811) |
| Security scans / `sbom` | 20 s | succès | [51656661811](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661811) |
| Security scans / `osv-scanner` | 18 s | succès | [51656661811](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661811) |
| Security scans / `trivy` | 33 s | succès | [51656661811](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51656661811) |

Cette nouvelle exécution confirme les succès tests, intégration, lint,
OpenAPI, SAST et scans de dépendances sur les six commits publiés; les deux
gates secrets échouent encore. Elle ne constitue toujours pas une comparaison
avec/sans IA.

## Exécution GitHub antérieure de la PR #61 — HEAD `9c2a4d9`

Vérification en lecture seule d'une tête antérieure, `9c2a4d9fea39e0e8b73b0a88587b030ac7429cd4`,
avec `gh pr checks 61`. Les durées sont celles affichées par GitHub et les
workflows s'exécutent en parallèle. Le HEAD publié actuel est documenté ci-dessous.

| Workflow / job | Durée | Résultat observé | Exécution |
|---|---:|---|---|
| CI / `lint` | 17 s | succès | [51660574890](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574890) |
| CI / `tests` | 26 s | succès | [51660574890](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574890) |
| CI / `tests-integration` | 31 s | succès | [51660574890](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574890) |
| CI / `openapi-valide` | 8 s | succès | [51660574890](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574890) |
| CI / `secrets-scan` | 6 s | échec | [51660574890](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574890) |
| SAST / `sast-semgrep` | 32 s | succès | [51660574377](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574377) |
| SAST / `sast-codeql` | 52 s | succès | [51660574377](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574377) |
| Secrets / `gitleaks` | 14 s | échec | [51660574422](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574422) |
| Security scans / `npm-audit` | 19 s | succès (`--omit=dev`) | [51660574407](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574407) |
| Security scans / `sbom` | 14 s | succès | [51660574407](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574407) |
| Security scans / `osv-scanner` | 22 s | succès | [51660574407](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574407) |
| Security scans / `trivy` | 32 s | succès | [51660574407](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51660574407) |
| GitHub / `CodeQL` | 2 s | succès | [159688907129](https://github.com/cowork-devsecops-team/cowork-devsecops/runs/159688907129) |

Les deux contrôles de secrets échouent toujours sur les détections historiques
documentées séparément. Ces résultats ne prouvent pas que les valeurs sont
inoffensives ou révoquées. Aucun contournement n'a été appliqué. Les captures
historiques présentes dans `preuves/` ne remplacent pas ces liens de runs
actuels.

## Exécution GitHub de la tête publiée actuelle de la PR #61

Vérification en lecture seule du HEAD `2ca5f5b680aaa04b4fd2176378f0ad4b996a006b`
le 24 décembre 2026 avec `gh pr checks 61`. Les workflows s'exécutent en
parallèle; les durées ne s'additionnent pas.

| Workflow / job | Durée | Résultat observé | Exécution |
|---|---:|---|---|
| CI / `lint` | 14 s | succès | [51670324786](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324786) |
| CI / `tests` | 24 s | succès | [51670324786](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324786) |
| CI / `tests-integration` | 23 s | succès | [51670324786](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324786) |
| CI / `openapi-valide` | 13 s | succès | [51670324786](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324786) |
| CI / `secrets-scan` | 5 s | échec | [51670324786](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324786) |
| SAST / `sast-semgrep` | 32 s | succès | [51670324779](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324779) |
| SAST / `sast-codeql` | 1 min 6 s | succès | [51670324779](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324779) |
| Secrets / `gitleaks` | 6 s | échec | [51670324776](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324776) |
| Security scans / `npm-audit` | 13 s | succès (`--omit=dev`) | [51670324778](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324778) |
| Security scans / `sbom` | 15 s | succès | [51670324778](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324778) |
| Security scans / `osv-scanner` | 17 s | succès | [51670324778](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324778) |
| Security scans / `trivy` | 27 s | succès | [51670324778](https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51670324778) |
| GitHub / `CodeQL` | 5 s | succès | [159721334184](https://github.com/cowork-devsecops-team/cowork-devsecops/runs/159721334184) |

Les deux checks secrets signalent les mêmes chemins/règles que l'exécution
précédente documentée; leur contenu n'est pas reproduit et leur nature reste
à confirmer par Mohamed. Aucun check n'était en attente lors de cette lecture.
