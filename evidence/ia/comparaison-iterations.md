# Comparaison des itérations de l'évaluation IA

Mêmes 30 alertes, mêmes étiquettes humaines. Fichiers comparés : Itération 1 = `evaluation.md`, Itération 2 = `evaluation-iteration-2.md`, Itération 3 = `evaluation-iteration-3.md`.

| Mesure | Itération 1 | Itération 2 | Itération 3 |
| --- | --- | --- | --- |
| Fausses alertes écartées | 8 / 13 (62 %) | 4 / 13 (31 %) | 5 / 13 (38 %) |
| **Vrais problèmes écartés à tort** | **1** | **1** | **0** |
| Alertes à lire par un humain | 21 / 30 | 25 / 30 | 25 / 30 |
| Accord quand l'IA tranche | 24 / 29 (83 %) | 20 / 28 (71 %) | 25 / 30 (83 %) |
| Réponses invalides (erreur Gemini) | 1 | 2 | 0 |
| Jetons par alerte | 718 | 836 | 829 |
| Durée totale | 192.3 s | 191.9 s | 192.1 s |

## Alertes dont l'avis a changé

| # | Outil | Étiquette humaine | Itération 1 | Itération 2 | Itération 3 |
| --- | --- | --- | --- | --- | --- |
| 2 | semgrep oss | vrai problème | vrai problème (revue) | vrai problème | vrai problème (revue) |
| 7 | semgrep oss | vrai problème | fausse alerte (écartée) | fausse alerte (revue) | fausse alerte (revue) |
| 8 | semgrep oss | vrai problème | incertain (revue) | vrai problème (revue) | vrai problème (revue) |
| 12 | semgrep oss | vrai problème | vrai problème (revue) | fausse alerte (revue) | vrai problème (revue) |
| 13 | semgrep oss | vrai problème | vrai problème (revue) | fausse alerte (écartée) | vrai problème (revue) |
| 16 | semgrep oss | vrai problème | vrai problème (revue) | incertain (revue) | vrai problème (revue) |
| 21 | eslint | fausse alerte | fausse alerte (écartée) | fausse alerte (revue) | fausse alerte (revue) |
| 23 | eslint | fausse alerte | fausse alerte (écartée) | vrai problème (revue) | fausse alerte (revue) |
| 24 | gitleaks | fausse alerte | fausse alerte (écartée) | fausse alerte (revue) | fausse alerte (revue) |
| 28 | zap | fausse alerte | fausse alerte (écartée) | incertain (revue) | fausse alerte (écartée) |

« (écartée) » : l'IA a dit « fausse alerte » et aucun garde-fou n'a demandé de revue humaine.
« (revue) » : un humain doit relire l'alerte.

Attention : le modèle ne répond pas toujours pareil d'un passage à l'autre (et Gemini renvoie parfois une
erreur 503). Une différence d'une ou deux alertes peut venir du hasard, pas seulement du changement testé.
