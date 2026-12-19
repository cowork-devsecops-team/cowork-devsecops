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
2. Mettre **uniquement** les fichiers de `jeu/` dans `ai/n8n/rapports/`.
3. Dans n8n, lancer le workflow « CoWork - tri des alertes par IA ». Il écrit
   `ai/n8n/resultats/triage.json`.
4. À la racine du dépôt : `node ai/evaluation/evaluer.mjs`.
5. Résultat : `evidence/ia/evaluation.md` (lisible) et `evidence/ia/evaluation.json`.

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
