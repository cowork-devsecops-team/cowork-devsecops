# DAST : scan de l'API avec OWASP ZAP

Responsable : rôle D. Pratique Tier 1 n°9 « Tests dynamiques (DAST) ».

ZAP **attaque l'API pendant qu'elle tourne**, comme un pirate. Il lit `openapi.yaml` pour
connaître toutes les routes, puis envoie des requêtes piégées : injection SQL, XSS, injection
de commandes, etc. Il vérifie aussi les en-têtes de sécurité et les messages d'erreur.

Le SAST (Semgrep, CodeQL) lit le code. Le DAST, lui, teste l'application **en marche**. Il voit
ce que le SAST ne voit pas : un en-tête oublié, un CORS trop ouvert, une erreur trop bavarde.

## Dans la pipeline (automatique)

Le job **`dast-zap`** (`.github/workflows/dast.yml`) tourne sur chaque pull request :

1. il démarre l'API dans la pipeline (pas besoin du staging) ;
2. ZAP la scanne à partir d'`openapi.yaml` ;
3. les rapports sont gardés dans l'artefact **`zap-report`** (HTML, JSON, Markdown). Le JSON est
   lu ensuite par le module IA de tri des alertes ;
4. un résumé s'affiche dans la page du job (onglet *Summary*).

**Quand le job échoue-t-il ?** Seulement si ZAP trouve une faille classée **FAIL** dans
`dast/rules.tsv` : en-tête `X-Content-Type-Options` absent, `X-Powered-By` qui révèle la
technologie, CORS trop ouvert, stack trace renvoyée au client, XSS, injection SQL, injection de
commandes. Le reste apparaît en avertissement dans le rapport, à analyser par écrit.

## Sur ton PC (pour comprendre ce que ZAP trouve)

Il faut Docker Desktop. Commandes pour Git Bash, à la racine du projet.

**Terminal 1 : l'API, avec la limite de requêtes relevée**

```bash
RATE_LIMIT_MAX=100000 QR_SIGNING_KEY=$(openssl rand -hex 32) npm run dev
```

**Terminal 2 : le scan** (quelques minutes, la première fois il télécharge ZAP)

```bash
bash dast/zap-local.sh
```

Puis ouvre `zap-local/zap-report.html` dans ton navigateur. Le dossier `zap-local/` n'est jamais
envoyé sur GitHub.

## Pourquoi relever la limite de requêtes ?

L'API refuse plus de 100 requêtes par minute et par IP (réponse **429**) : c'est une protection
contre la force brute. ZAP envoie des centaines de requêtes, il serait bloqué et ne testerait
presque rien. On relève donc la limite **seulement pendant le scan**, avec `RATE_LIMIT_MAX`.
Jamais en production. Un test Jest vérifie que la limite marche (`tests/health.test.ts`).

## Lire le rapport

Chaque alerte a un niveau de risque (*High*, *Medium*, *Low*, *Informational*) et une confiance.
Pour chacune, noter dans `evidence/dast/` : vrai ou faux positif, pourquoi, et la correction.
C'est aussi le jeu de test du module IA de tri.

Aujourd'hui l'API n'a que `/health` et `/metrics` : les autres routes d'`openapi.yaml` répondent
404, et ZAP trouvera surtout des alertes d'information. Relancer le scan quand A et B ajoutent
leurs routes, puis sur les branches `vuln/*` pour prouver que ZAP détecte les failles semées
(par exemple le CORS ouvert).
