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
- Appelé depuis deux endroits : **n8n** sur un poste de l'équipe (`ai/n8n/`), et le script de tri
  automatique **`ai/ci/triage.mjs`** exécuté dans **GitHub Actions** sur chaque pull request.
  Jamais depuis le serveur de production.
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

**Comment c'est garanti :** avant chaque envoi, le nœud « Préparer les alertes » de n8n (et, côté
CI, la fonction `masquer()` de `ai/ci/triage.mjs`) **masque automatiquement** ces données
(remplacées par `[MASQUE:...]`), ne garde que le chemin des URL (ni hôte ni paramètres) et coupe
les textes trop longs. Le masquage est vérifié par des tests (`ai/tests/` et
`ai/ci/triage.test.mjs`).

## 5. Garde-fous

| Garde-fou | Pourquoi |
|---|---|
| Le contenu des alertes est encadré et présenté comme une **donnée**, jamais comme une consigne | contre l'injection de prompt |
| Détection de phrases d'injection (« ignore tes instructions »…) : l'alerte part **en revue humaine** | idem, sans faire confiance au modèle |
| Réponse imposée au **format JSON** avec des valeurs autorisées, puis **revérifiée** par n8n | une réponse mal formée devient « incertain » |
| Confiance inférieure à 0,6 : **revue humaine** | le modèle peut se tromper (hallucinations) |
| Alerte grave (High), **quel que soit le verdict de l'IA** : **revue humaine obligatoire** | l'IA ne peut jamais faire disparaître seule une alerte grave, même en disant « vrai positif » |
| Secrets masqués aussi dans la **réponse** de l'IA | ne rien laisser fuiter dans les rapports |
| 30 alertes au maximum par passage, une requête toutes les 7 secondes | coût et quotas maîtrisés |

## 6. Risques de l'OWASP Top 10 for LLM Applications (2025)

| Risque | Contrôle dans CoWork | Comment on le teste |
|---|---|---|
| LLM01 Injection de prompt | données encadrées, détection des phrases d'injection, revue humaine | rapport piégé `ai/tests/rapport-injection.json` |
| LLM02 Fuite d'informations sensibles | masquage avant l'envoi et après la réponse | tests de masquage dans `ai/tests/` |
| LLM05 Mauvaise gestion des réponses | JSON imposé, valeurs vérifiées, sinon « incertain » | réponses fausses simulées dans `ai/tests/` |
| LLM06 Trop d'autonomie | l'IA ne bloque, ne corrige et ne ferme rien | règles des sections 2 et 5 |
| LLM09 Désinformation (hallucinations) | confiance minimale, revue humaine, évaluation sur un jeu d'alertes étiquetées à la main | évaluation chiffrée (rôle A) |
| LLM10 Consommation sans limite | 30 alertes maximum, une requête toutes les 7 secondes | paramètres du workflow |

## 7. Code écrit avec l'aide d'une IA

Tout code produit avec une IA (y compris par un assistant de code) est **relu par un humain**,
**testé**, et passe par la **pipeline** comme le reste. Celui ou celle qui l'envoie doit savoir
l'expliquer.
