# Règles d'usage de l'IA dans la pipeline CoWork

Responsable : rôle D. À relire par toute l'équipe : elles s'appliquent à tout le monde.

## 1. Ce que l'IA a le droit de faire

L'IA est un **assistant de tri**. Pour chaque alerte d'un outil de sécurité (ZAP, Semgrep, CodeQL), elle :

1. donne un **avis** : vrai positif probable, faux positif probable, ou incertain ;
2. **explique** l'alerte en quelques phrases simples ;
3. **propose** une piste de correction.

## 2. Ce que l'IA n'a jamais le droit de faire

- **Bloquer ou débloquer un déploiement.** Les security gates restent décidées par les outils
  (ZAP, Semgrep, CodeQL, gitleaks) dans GitHub Actions, jamais par l'IA.
- **Modifier le code ou fusionner une pull request.** Un correctif proposé par l'IA est relu par
  un humain et passe par les tests et la pipeline, comme n'importe quel code.
- **Fermer ou rejeter une alerte seule.** Rejeter une alerte (par exemple « False positive » dans
  GitHub) est une décision humaine, écrite et justifiée.

## 3. Le modèle utilisé

- **Google Gemini, modèle Flash**, par l'API, avec l'**offre gratuite**. Le nom exact du modèle
  est noté dans chaque fichier de résultats (`modele`).
- Appelé depuis **n8n** sur un poste de l'équipe (`ai/n8n/`), jamais depuis le serveur de production.
- La clé d'API est rangée dans le **gestionnaire de credentials de n8n**. Jamais dans le code,
  jamais dans un fichier envoyé sur GitHub, jamais dans un message.

**Conséquence de l'offre gratuite :** Google peut conserver ce qu'on lui envoie et s'en servir
pour améliorer ses produits, et des personnes peuvent le relire. On n'envoie donc **que des
données fictives** : c'est le cas de CoWork (application d'école, paiement en mode test,
aucun vrai utilisateur). Un passage à des données réelles imposerait une offre payante ou un
modèle local (Ollama).

## 4. Données interdites

Il est interdit d'envoyer à l'IA, et à tout outil d'IA en général (ChatGPT, Copilot…) :

| Interdit | Exemples |
|---|---|
| Secrets | clés d'API, clés Stripe, `QR_SIGNING_KEY`, `METRICS_TOKEN`, mots de passe, contenu de `.env` |
| Jetons | JWT, refresh tokens, cookies de session, jetons GitHub |
| Données de paiement | numéros de carte (même de test), IBAN |
| Données personnelles | e-mails, noms, adresses IP de vraies personnes |
| Infrastructure | noms d'hôtes internes, adresses du staging et de la production |

**Comment c'est garanti, en trois couches :**

1. **Blocage.** Si une alerte contient un **secret** (clé privée, JWT, clé Stripe, Google, GitHub
   ou AWS, secret de webhook, numéro de carte valide, ou valeur longue et très variée après un mot
   comme `key`, `secret`, `token`, à la manière de gitleaks), elle **n'est pas envoyée du tout**,
   même masquée. Le nœud « Secret detecte ? » l'arrête, et elle part en revue humaine.
2. **Masquage.** Les autres données sensibles (mots de passe faibles, e-mails, jetons « Bearer »)
   sont remplacées par `[MASQUE:...]`. On ne garde que le chemin des URL (ni hôte ni paramètres),
   et les textes trop longs sont coupés.
3. **Dernier contrôle.** Juste avant l'envoi, la requête complète est fouillée une deuxième fois.
   Si un secret y est encore, l'alerte est bloquée.

Le tout est vérifié par des tests (`tests/ia-triage.test.ts`), avec de faux secrets fabriqués en
morceaux pour ne pas déclencher gitleaks.

## 5. Garde-fous

| Garde-fou | Pourquoi |
|---|---|
| Le contenu des alertes est encadré et présenté comme une **donnée**, jamais comme une consigne | contre l'injection de prompt |
| Détection de phrases d'injection (« ignore tes instructions »…) **et du vocabulaire du tri** (« faux positif », « verdict », « confiance »…) dans les données de l'application analysée : l'alerte part **en revue humaine** | idem, sans faire confiance au modèle ; la 2e règle vient de la démo avant/après (2 variantes repérées sur 5, puis 5 sur 5) |
| Réponse imposée au **format JSON** avec des valeurs autorisées, puis **revérifiée** par n8n | une réponse mal formée devient « incertain » |
| Confiance inférieure à 0,6 : **revue humaine** | le modèle peut se tromper (hallucinations) |
| Alerte grave (High) déclarée « faux positif » par l'IA : **revue humaine** | l'IA ne peut pas faire disparaître seule une alerte grave |
| Alerte qui contient un **secret** : **jamais envoyée** (nœud « Secret detecte ? ») | aucun secret chez Google, même masqué |
| Alerte **sur** un secret (clé en dur, mot de passe, jeton, gitleaks) déclarée « faux positif » : **revue humaine** | la preuve est souvent ailleurs dans le fichier : l'évaluation l'a montré (itération 1), et ce garde-fou a marché à chaque passage (itérations 2 et 3) |
| L'IA ne conclut jamais « faux positif » sur une supposition : sans preuve visible, « incertain » | même raison |
| Secrets masqués aussi dans la **réponse** de l'IA | ne rien laisser fuiter dans les rapports |
| 30 alertes au maximum par passage, une requête toutes les 7 secondes | coût et quotas maîtrisés |

## 6. Risques de l'OWASP Top 10 for LLM Applications (2025)

| Risque | Contrôle dans CoWork | Comment on le teste |
|---|---|---|
| LLM01 Injection de prompt | données encadrées, détection des phrases d'injection, revue humaine | démo avant/après sur 5 variantes : 2 failles fermées à tort sans défenses, 0 avec (`evidence/ia/injection-avant-apres.md`) |
| LLM02 Fuite d'informations sensibles | blocage des alertes avec secret, masquage avant l'envoi et après la réponse | tests de blocage et de masquage (`tests/ia-triage.test.ts`) |
| LLM05 Mauvaise gestion des réponses | JSON imposé, valeurs vérifiées, sinon « incertain » | réponses fausses simulées dans `ai/tests/` |
| LLM06 Trop d'autonomie | l'IA ne bloque, ne corrige et ne ferme rien | règles des sections 2 et 5 |
| LLM09 Désinformation (hallucinations) | confiance minimale, revue humaine, évaluation sur un jeu d'alertes étiquetées à la main | évaluation chiffrée : `ai/evaluation/` (rôle D) |
| LLM10 Consommation sans limite | 30 alertes maximum, une requête toutes les 7 secondes, jetons et durée mesurés | paramètres du workflow, `triage.json` |

## 7. Code écrit avec l'aide d'une IA

Tout code produit avec une IA (y compris par un assistant de code) est **relu par un humain**,
**testé**, et passe par la **pipeline** comme le reste. Celui ou celle qui l'envoie doit savoir
l'expliquer.
