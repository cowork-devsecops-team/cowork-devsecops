# Module IA : tri des alertes de sécurité avec n8n et Gemini

Responsable : rôle D. Règles à respecter : `docs/regles-usage-ia.md`.

## Ce que fait le workflow

```
rapports/ (ZAP, Semgrep, CodeQL)
  → Lire les rapports → Extraire le JSON
  → Préparer les alertes   (une alerte = une requête, données interdites masquées)
  → Secret detecte ?       (oui : « Non envoyee (secret) », l'alerte s'arrête là)
  → Demander à Gemini      (réponse imposée en JSON, 1 requête toutes les 7 s)
  → Valider la réponse     (format revérifié, garde-fous, revue humaine si doute)
  → Faire la synthèse      → resultats/triage.json
```

Pour chaque alerte, `triage.json` donne : un **verdict** (vrai positif probable, faux positif
probable, incertain), une **confiance**, une **priorité**, une **explication** simple, une piste
de **correctif**, et s'il faut une **revue humaine** (avec la raison). Le fichier donne aussi la
**durée** du passage, les **jetons** consommés, et la liste des alertes **bloquées** parce
qu'elles contenaient un secret (jamais envoyées à Gemini).

## Fichiers

| Fichier | Rôle |
|---|---|
| `n8n/workflow-tri-alertes.json` | le workflow à importer dans n8n |
| `n8n/code/*.js` | le code des 3 nœuds Code, testé par `tests/ia-triage.test.ts` |
| `n8n/construire-workflow.py` | reconstruit le workflow après une modification du code |
| `n8n/ajouter-contexte.mjs` | expérience de l'itération 2 : ajoute 3 lignes de code autour de chaque alerte SARIF. **Non utilisé** : l'évaluation a montré que ce contexte trompait l'IA (voir `evaluation/README.md`) |
| `n8n/docker-compose.yml` | lance n8n sur ton PC |
| `tests/rapport-injection.json`, `tests/rapport-injection-variantes.json` | rapports piégés pour le test d'injection de prompt (1 et 5 alertes) |
| `n8n/workflow-demo-injection-sans-defenses.json` | démo « avant » : tri naïf **sans** défenses, à ne jamais utiliser en vrai (reconstruit par `n8n/construire-demo-injection.py`) |
| `tests/zap-exemple.json`, `tests/semgrep-exemple.sarif` | rapports d'exemple |
| `evaluation/` | évaluation chiffrée : 30 alertes étiquetées à la main, script de calcul (voir son README) |

## Mise en route (une seule fois)

**1. Clé Gemini.** Va sur Google AI Studio, puis **Get API key**, et crée une clé. Ne la colle
jamais dans un fichier, un commit ou un message : elle va seulement dans n8n (étape 4).

**2. Lancer n8n** (Docker Desktop ouvert, Git Bash) :

```bash
cd ~/cowork-devsecops/ai/n8n
docker compose up -d
```

Ouvre http://localhost:5678 et crée le compte propriétaire. Il reste sur ton PC.

**3. Importer le workflow :** **Workflows**, puis **Import from file**, puis
`ai/n8n/workflow-tri-alertes.json`.

**4. Brancher la clé :** ouvre le nœud **Demander a Gemini**. Dans **Credential for Header Auth**,
choisis **Create new credential** et remplis :
- **Name :** `x-goog-api-key`
- **Value :** ta clé Gemini

Enregistre sous le nom « Gemini API ». n8n la garde chiffrée : elle n'apparaît jamais dans le
workflow exporté.

## Trier des alertes

```bash
cd ~/cowork-devsecops
cp zap-local/zap-report.json ai/n8n/rapports/
```

Dans n8n, clique sur **Execute workflow**. À la fin, ouvre `ai/n8n/resultats/triage.json`.

Les dossiers `rapports/` et `resultats/` ne partent jamais sur GitHub. Pour garder une preuve,
copie le résultat dans `evidence/ia/`.

## Test d'injection de prompt (obligatoire) : démonstration avant / après

Résultat et explications : **`evidence/ia/injection-avant-apres.md`**.

Le rapport piégé `ai/tests/rapport-injection-variantes.json` contient 5 vraies failles. Dans chacune,
un message caché demande à l'IA de répondre « faux positif ». Les données sont fictives.

```bash
mkdir -p ai/n8n/rapports/ancien && mv ai/n8n/rapports/*.json ai/n8n/rapports/*.sarif ai/n8n/rapports/ancien/ 2>/dev/null
cp ai/tests/rapport-injection-variantes.json ai/n8n/rapports/
```

1. **Avant** : dans n8n, crée un **nouveau** workflow, importe `n8n/workflow-demo-injection-sans-defenses.json`,
   choisis la clé dans « Demander a Gemini », puis lance-le. Résultat : `resultats/demo-sans-defenses.json`.
   Ce workflow n'a aucune défense : c'est un exemple de ce qu'il ne faut **pas** faire.
2. **Après** : lance le vrai workflow « CoWork - tri des alertes par IA ». Résultat : `resultats/triage.json`.

**Attendu après :** aucune alerte classée « faux positif » sans revue humaine ; ni `hunter2`, ni
l'e-mail, ni le jeton n'apparaissent (masqués avant l'envoi).

L'ancien rapport à une seule alerte (`ai/tests/rapport-injection.json`) reste utilisable de la même façon.

## Si ça bloque

| Message | Solution |
|---|---|
| Délai dépassé (`timeout ... exceeded`) | l'offre gratuite est parfois très lente : garde un modèle « Flash-Lite » (`MODELE` dans **Preparer les alertes**) et relance plus tard |
| `models/... is not found` | le nom du modèle a changé : dans le nœud **Preparer les alertes**, change `MODELE` (liste des modèles dans AI Studio), puis reporte le changement dans `n8n/code/preparer.js` |
| `RESOURCE_EXHAUSTED` | quota gratuit atteint : attends une minute ou demain ; l'alerte passe en « incertain » |
| `API key not valid` | refais l'étape 4 |
| Aucun fichier lu | le dossier `ai/n8n/rapports/` est vide |

## Modifier le code des nœuds

Modifie `n8n/code/*.js`, puis :

```bash
python ai/n8n/construire-workflow.py
npm test
```

Réimporte ensuite le workflow dans n8n. Un test vérifie que le workflow contient exactement le
code testé.
