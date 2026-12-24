# Évaluation chiffrée du tri des alertes par IA

Responsable : rôle D. Question : **le tri par Gemini réduit-il le travail humain sans faire
disparaître de vrais problèmes ?**

## Le jeu de 30 alertes (`jeu/`)

| Fichier | Outil | Alertes | D'où elles viennent |
|---|---|---|---|
| `01-zap-cowork-avant-correction.json` | ZAP | 6 | Scan DAST de **notre API**, le 15 décembre, **avant** la correction des erreurs 500. Reconstruit à partir de `evidence/dast/01-zap-avant-correction.md` (le JSON d'origine avait été remplacé par le scan suivant). |
| `02-semgrep-juice-shop.sarif` | Semgrep | 18 | **OWASP Juice Shop** (application Node.js volontairement vulnérable, licence MIT), analysée avec **exactement les règles de notre CI** (`p/nodejs`, `p/expressjs`, `p/security-audit`) sur `routes/`, `lib/`, `models/` et `server.ts`. |
| `03-eslint-cowork.sarif` | ESLint (plugin security) | 4 | Avertissements réels sur **notre code** (version du 18 décembre). |
| `04-codeql-cowork.sarif` | CodeQL | 1 | Alerte réelle de la PR #2 (journalisation du port), rejetée comme faux positif. |
| `05-gitleaks-cowork.sarif` | gitleaks | 1 | Alerte réelle du 19 décembre (fausse clé de test), valeur déjà masquée (`--redact`). |

**Pourquoi Juice Shop ?** Semgrep ne trouve **aucune** alerte dans notre code, même avec des
règles en plus. Sans vrais problèmes dans le jeu, on ne pourrait pas vérifier que l'IA ne fait
pas disparaître une vraie faille. Juice Shop apporte des failles connues (injection SQL,
redirection ouverte, `eval`, dossiers exposés) et aussi des pièges qui ressemblent à des failles.

**Biais retiré :** le code de Juice Shop contient des commentaires `vuln-code-snippet vuln-line`
qui donnent la réponse. Ils ont été **supprimés** des extraits avant l'envoi à l'IA.

**Aucun secret :** le dossier `jeu/` a été vérifié avec gitleaks (aucune fuite), et le nœud
« Préparer les alertes » ne bloque aucune de ces 30 alertes.

## Les étiquettes humaines (`etiquettes.csv`)

Chaque alerte reçoit à la main l'étiquette **vrai** (vrai problème) ou **faux** (fausse alerte).
Les colonnes `proposition` et `raison` donnent une première lecture du code. **La colonne
`etiquette` est remplie par la personne qui évalue, après avoir vérifié chaque alerte.** Le
script refuse de calculer tant qu'une étiquette manque. Le fichier s'ouvre dans Excel
(séparateur `;`).

## Lancer l'évaluation

1. Remplir la colonne `etiquette` de `etiquettes.csv` (avant de regarder les avis de l'IA).
2. Mettre **uniquement** les fichiers de `jeu/` dans `ai/n8n/rapports/` (sans contexte : voir « Itérations »).
3. Dans n8n, lancer le workflow « CoWork - tri des alertes par IA ». Il écrit
   `ai/n8n/resultats/triage.json`.
4. À la racine du dépôt : `node ai/evaluation/evaluer.mjs` (ou, pour garder les anciens résultats :
   `node ai/evaluation/evaluer.mjs ai/n8n/resultats/triage.json evaluation-iteration-3`).
5. Résultat : `evidence/ia/evaluation.md` (lisible) et `evidence/ia/evaluation.json`.

## Itérations : ce qu'on a changé après la première mesure

La première mesure (`evidence/ia/evaluation.md`) a montré **1 vrai problème écarté à tort** :
la clé privée écrite en dur dans Juice Shop (alerte n° 7). L'IA ne voyait que la ligne
`jwt.sign(user, privateKey, ...)`, pas la clé, définie 30 lignes plus haut, et a supposé que
tout allait bien.

**Itération 2** : trois changements, valables pour toutes les alertes (pas seulement celles du jeu) :

1. **Contexte** : `ai/n8n/ajouter-contexte.mjs` ajoute 3 lignes avant et après la ligne signalée
   (comme CodeQL le fait déjà). Jamais pour une alerte qui parle d'un secret, pour ne pas copier
   le secret dans le rapport. Jeu utilisé : `jeu-v2/` (mêmes 30 alertes, mêmes identifiants, avec
   le contexte ; les lignes de Juice Shop qui donnent la réponse — `vuln-code-snippet`,
   `challengeUtils`, `...Challenge...` — ont été retirées).
2. **Consigne** : l'IA ne doit jamais conclure « faux positif » sur une supposition ; si la preuve
   n'est pas visible, elle répond « incertain ».
3. **Garde-fou** : une alerte sur un secret (clé en dur, mot de passe, jeton, gitleaks) déclarée
   « faux positif » part toujours en revue humaine.

Résultat (`evidence/ia/evaluation-iteration-2.md`) : le garde-fou a sauvé l'alerte n° 7, mais
**le contexte a trompé l'IA**. Sur la redirection ouverte (n° 12 et 13), elle a vu
`if (security.isRedirectAllowed(toUrl))` et a conclu « faux positif », sans voir l'intérieur de
cette fonction (qui est mal écrite). Elle n'a pas respecté la consigne n° 2. L'alerte n° 13 a été
écartée à tort.

**Itération 3** : on garde la consigne et le garde-fou, **sans le contexte** (jeu `jeu/`).
Résultat (`evidence/ia/evaluation-iteration-3.md`) : **0 vrai problème écarté à tort**.

**Choix final : configuration de l'itération 3.** `ajouter-contexte.mjs` reste dans le dépôt pour
rejouer l'expérience, mais **on ne l'utilise pas** avant le tri.

Comparaison des trois passages : `evidence/ia/comparaison-iterations.md`, produite par
`node ai/evaluation/comparer.mjs evaluation evaluation-iteration-2 evaluation-iteration-3`.

| | Itération 1 | Itération 2 | Itération 3 (choix final) |
|---|---|---|---|
| Vrais problèmes écartés à tort | 1 | 1 | **0** |
| Fausses alertes écartées | 8 / 13 | 4 / 13 | 5 / 13 |
| Alertes à lire par un humain | 21 / 30 | 25 / 30 | 25 / 30 |
| Accord quand l'IA tranche | 83 % | 71 % | 83 % |

**Le prix de la sécurité :** l'itération 3 écarte moins de fausses alertes que l'itération 1
(5 au lieu de 8), parce que les garde-fous et la consigne envoient plus d'alertes en revue
humaine. On préfère lire 4 alertes de plus plutôt que de laisser passer une vraie faille.

**Ce qui a marché :** le garde-fou sur les secrets, une règle fixe dans `valider.js`, ne dépend pas
du modèle : il marche à chaque passage. Le contexte et la consigne, eux, dépendent de ce que le
modèle en fait.

**Limites honnêtes :**

- Ces changements ont été trouvés en regardant les erreurs sur ce même jeu d'alertes. Les
  itérations 2 et 3 sont donc avantagées : il faudrait un nouveau jeu pour confirmer.
- Un seul passage par itération. Le modèle ne répond pas toujours pareil (température 0,1,
  erreurs 503 de Gemini) : une différence d'une ou deux alertes peut venir du hasard.
- Le contexte n'est pas une mauvaise idée en soi, mais 3 lignes ne suffisent pas : l'IA voit
  l'appel d'une fonction de vérification sans voir ce qu'elle fait, et lui fait confiance.

## Ce qu'on mesure

| Mesure | Définition |
|---|---|
| Fausses alertes à lire, sans / avec IA | Sans IA, un humain lit tout. Avec IA, une alerte est **écartée** si l'IA dit « fausse alerte » **et** qu'aucun garde-fou ne demande une revue humaine. |
| Vrais problèmes écartés à tort | Le chiffre le plus important : il doit rester à **0**. |
| Accord | Parmi les alertes où l'IA tranche (hors « incertain »), part des avis identiques à l'étiquette humaine. |
| Coût | Requêtes, jetons (`usageMetadata` de Gemini), durée totale du workflow. Offre gratuite : 0 €. |

## Limites

- 30 alertes : c'est un ordre de grandeur, pas une statistique solide.
- Les étiquettes sont celles d'une seule personne.
- 18 alertes viennent d'une autre application que CoWork : l'IA juge le code, pas notre contexte.
- Le modèle (`gemini-3.5-flash-lite`, offre gratuite) peut changer ou répondre différemment d'un
  passage à l'autre : la date et le modèle sont notés dans les résultats.
