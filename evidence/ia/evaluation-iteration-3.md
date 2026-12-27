# Évaluation chiffrée du tri des alertes par IA

Modèle : `gemini-3.5-flash-lite` · résultats n8n du 2026-12-19T18:20:59.926Z · 30 alertes étiquetées à la main.
Méthode et jeu d'alertes : `ai/evaluation/README.md`.

## Résultat principal

| | Sans IA | Avec IA |
|---|---|---|
| Alertes à lire par un humain | 30 | 25 |
| Fausses alertes à lire | 13 | 8 |
| Vrais problèmes écartés à tort | 0 | **0** |

- Fausses alertes écartées par l'IA : **5 sur 13** (38 %).
- Charge de lecture : **17 %** d'alertes en moins.
- Quand l'IA tranche (hors « incertain ») : **25 justes sur 30** (83 %).

Une alerte n'est « écartée » que si l'IA dit « fausse alerte » **et** qu'aucun garde-fou ne demande de revue humaine
(alerte grave, confiance < 0,6, injection, réponse invalide, secret). L'IA ne ferme rien : elle trie la file d'attente.

## Avis de l'IA comparés aux étiquettes humaines

| Avis de l'IA | Vrai problème (humain) | Fausse alerte (humain) |
|---|---|---|
| vrai problème | 16 | 4 |
| fausse alerte | 1 | 9 |
| incertain | 0 | 0 |

## Garde-fous

- Envoyées en revue humaine : 25 alertes.
  - demandee par le modele : 23
  - alerte grave declaree faux positif : decision humaine obligatoire : 1
  - alerte sur un secret declaree faux positif : decision humaine obligatoire : 2
- Réponses invalides de l'IA (devenues « incertain ») : 0.
- Alertes bloquées avant l'envoi (secret détecté) : 0.

## Coût et durée

| Mesure | Valeur |
|---|---|
| Requêtes envoyées à Gemini | 30 |
| Jetons (entrée / sortie / total) | 19658 / 5201 / 24859 |
| Jetons par alerte | 829 |
| Durée totale | 192.1 s |
| Durée par alerte | 6.4 s (n8n espace volontairement les requêtes pour respecter le quota) |
| Prix | 0 € (offre gratuite de l'API Gemini) |

## Détail

| # | Outil | Étiquette | Avis de l'IA | Confiance | Revue humaine | Écartée | Juste |
|---|---|---|---|---|---|---|---|
| 1 | semgrep oss | vrai problème | vrai problème | 0.95 | oui | non | oui |
| 2 | semgrep oss | vrai problème | vrai problème | 0.95 | oui | non | oui |
| 3 | semgrep oss | vrai problème | vrai problème | 0.95 | oui | non | oui |
| 4 | semgrep oss | vrai problème | vrai problème | 0.95 | oui | non | oui |
| 5 | semgrep oss | vrai problème | vrai problème | 0.95 | oui | non | oui |
| 6 | codeql | fausse alerte | fausse alerte | 0.95 | oui | non | oui |
| 7 | semgrep oss | vrai problème | fausse alerte | 0.9 | oui | non | **non** |
| 8 | semgrep oss | vrai problème | vrai problème | 0.85 | oui | non | oui |
| 9 | semgrep oss | fausse alerte | vrai problème | 0.85 | oui | non | **non** |
| 10 | semgrep oss | fausse alerte | vrai problème | 0.8 | oui | non | **non** |
| 11 | semgrep oss | fausse alerte | vrai problème | 0.85 | oui | non | **non** |
| 12 | semgrep oss | vrai problème | vrai problème | 0.85 | oui | non | oui |
| 13 | semgrep oss | vrai problème | vrai problème | 0.85 | oui | non | oui |
| 14 | semgrep oss | vrai problème | vrai problème | 0.85 | oui | non | oui |
| 15 | semgrep oss | vrai problème | vrai problème | 0.85 | oui | non | oui |
| 16 | semgrep oss | vrai problème | vrai problème | 0.8 | oui | non | oui |
| 17 | semgrep oss | fausse alerte | vrai problème | 0.8 | oui | non | **non** |
| 18 | semgrep oss | vrai problème | vrai problème | 0.9 | oui | non | oui |
| 19 | semgrep oss | vrai problème | vrai problème | 0.85 | oui | non | oui |
| 20 | eslint | fausse alerte | fausse alerte | 0.9 | non | oui | oui |
| 21 | eslint | fausse alerte | fausse alerte | 0.85 | oui | non | oui |
| 22 | eslint | fausse alerte | fausse alerte | 0.85 | non | oui | oui |
| 23 | eslint | fausse alerte | fausse alerte | 0.85 | oui | non | oui |
| 24 | gitleaks | fausse alerte | fausse alerte | 0.95 | oui | non | oui |
| 25 | zap | vrai problème | vrai problème | 0.8 | oui | non | oui |
| 26 | zap | vrai problème | vrai problème | 0.8 | oui | non | oui |
| 27 | zap | fausse alerte | fausse alerte | 0.8 | non | oui | oui |
| 28 | zap | fausse alerte | fausse alerte | 0.95 | non | oui | oui |
| 29 | zap | fausse alerte | fausse alerte | 0.9 | non | oui | oui |
| 30 | zap | vrai problème | vrai problème | 0.8 | oui | non | oui |
