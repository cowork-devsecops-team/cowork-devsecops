# Rapport Role B — sections 7 et 8

État documentaire construit à partir des fichiers et vérifications disponibles
sur `integration/role-b-followups` au HEAD
`2ca5f5b680aaa04b4fd2176378f0ad4b996a006b`. Il ne remplace pas un
rapport global absent du dépôt et n'attribue pas à Role B le travail d'autres
rôles.

## 7. Usage réel de l'IA

Copilot a assisté les tâches Role B de revue du backend et des preuves,
d'ajustement du test PostgreSQL de concurrence, d'analyse des dépendances et
de mise à jour des documents de sécurité et d'intégration. Les demandes de
périmètre et les décisions de publication sont restées humaines; les tests et
les contrôles CI ont été utilisés pour vérifier les changements.

Aucune paire de tâches comparables avec et sans IA, aucun relevé du temps
actif/écoulé par condition et aucun groupe témoin ne sont disponibles. Les
durées GitHub Actions mesurent le temps des runners, pas le temps de
développement assisté. **Aucun gain de productivité attribuable à l'IA n'est
donc calculé ou revendiqué.** Le protocole est décrit dans
[`pipeline-perf.md`](pipeline-perf.md).

## 8. Pratiques, outils, intégration, détection, résultats et corrections

### Pratiques et outils

- Les démonstrations IDOR et QR replay restent sur des branches `vuln/*`
  isolées; elles ne sont pas fusionnées ni déployées. La démonstration Before
  du double booking n'est pas créée sans accord d'Asmaa et baseline vérifiable.
- Outils observés: Jest/Supertest, PostgreSQL 16 pour les tests d'intégration,
  validation OpenAPI, Semgrep, CodeQL, Gitleaks, `npm audit`, OSV-Scanner,
  Trivy et SBOM CycloneDX. Les durées et liens d'exécution sont consignés dans
  [`pipeline-perf.md`](pipeline-perf.md).
- Les tests d'authentification et de rôle utilisent des middlewares simulés.
  Aucun JWT réel, RBAC persistant, Stripe ni webhook n'est présenté comme
  intégré; les décisions correspondantes sont documentées dans
  [`role-b-integration-readiness.md`](role-b-integration-readiness.md).

### État des pratiques DevSecOps

| Pratique | État | Preuve et limite |
|---|---|---|
| Threat modeling | Non démontrée | Aucun modèle de menace ou artefact STRIDE n'a été trouvé dans les documents Role B consultés. |
| Branches, revues et protection | Partiellement réalisée | Le ruleset actif « Protection Main » cible la branche par défaut, exige une approbation et des checks. Les PR #59 et #61 ont Mohamed comme reviewer demandé, sans revue soumise au dernier contrôle; la protection des branches d'intégration n'est pas établie. |
| Hooks locaux | Partiellement réalisée | `.husky/pre-commit` lance `lint-staged`; Gitleaks n'est exécuté que si le binaire est installé. Aucun résultat de scan pre-commit n'est conservé. |
| CI, build et tests | Réalisée et démontrée | Sur `2ca5f5b`, lint, build/tests unitaires, tests PostgreSQL et validation OpenAPI réussissent dans les checks GitHub. Les tests n'intègrent pas JWT/RBAC ou paiement réels. |
| SAST | Réalisée et démontrée | Semgrep exécute les tests des règles personnalisées et le scan Node/Express; CodeQL est actif. Les deux checks passent sur `2ca5f5b`. |
| Dépendances et SBOM | Partiellement réalisée | L'audit production et les gates OSV/SBOM/Trivy passent; l'audit npm complet conserve 18 avis modérés dans l'arbre de développement et reste non bloquant. |
| Détection des secrets | Partiellement réalisée, gate en échec | Gitleaks et `secrets-scan` restent actifs et échouent sur les détections historiques documentées dans [`role-b-gitleaks-analysis.md`](../../preuves/role-b-gitleaks-analysis.md). La confirmation de Mohamed est en attente; aucun contournement n'est appliqué. |
| DAST | Non démontrée pour la livraison Role B | Aucun workflow DAST n'est présent dans les workflows de cette branche. Un check DAST-ZAP observé sur la PR d'intégration #58 ne démontre pas une exécution sur le HEAD Role B. |
| IaC | Dépendante du Role C, partiellement démontrée | `terraform.yml` valide le format/configuration Terraform et lance Trivy sur `infra/`; ces ressources et leur livraison relèvent du Role C. Aucun run IaC n'est revendiqué pour le HEAD #61. |
| Logs et monitoring | Partiellement réalisés | Pino, `/health`, métriques Prometheus et protection optionnelle de `/metrics` sont présents (`src/logger.ts`, `src/metrics.ts`, `src/routes/health.ts`). La collecte, les dashboards et les alertes déployés ne sont pas démontrés ici; le contrat de logs attribue la collecte à Role D. |

### Intégration et détection

Au contrôle de `gh pr checks 61` du 24 décembre 2026, la PR #61 est ouverte sur
le HEAD `2ca5f5b680aaa04b4fd2176378f0ad4b996a006b`. Les tests unitaires,
PostgreSQL d'intégration, lint, OpenAPI, Semgrep, CodeQL, npm-audit de
production, OSV-Scanner, SBOM et Trivy réussissent. `gitleaks` et
`secrets-scan` échouent encore sur deux détections historiques de règle `jwt`;
les mêmes fichiers sont absents des arbres base et HEAD de la PR. La nature
des valeurs reste à confirmer par Mohamed. Aucun secret n'est reproduit,
aucune exception n'a été ajoutée et aucun scanner n'a été désactivé.

### Résultats et corrections

- Le test de concurrence vérifie les réponses `201`/`409` et une seule ligne
  persistée; la preuve PostgreSQL After est dans
  `preuves/vuln-demos/double-booking-apres-tests.log`.
- L'audit npm complet documente 18 vulnérabilités modérées de l'arbre de
  développement; l'audit production `--omit=dev` ne trouve aucune
  vulnérabilité. Aucune rétrogradation de Jest ni mise à jour forcée n'est
  revendiquée.
- Les preuves IDOR et QR replay comprennent des journaux Before isolés et des
  journaux After réussis. Le test QR Before a été rejoué sur le commit vulnérable
  `2c7ae4a` dans un worktree détaché (1 échec attendu, 11 réussites); le log
  historique antérieur est conservé et son commit est distingué du snapshot
  vulnérable dans `preuves/vuln-demos/README.md`.
- Les captures historiques CI/scans ne couvrent pas les runs actuels de la
  tête publiée. Les liens GitHub des exécutions actuelles sont conservés dans
  `pipeline-perf.md`; aucune capture Gitleaks pre-commit n'est disponible,
  car le hook local indique qu'il saute le scan si Gitleaks n'est pas installé.

Les décisions encore attendues et les limites de preuve sont consignées dans
les documents de préparation d'intégration, d'analyse Gitleaks et de
démonstration. Ce rapport n'affirme ni fusion, ni publication supplémentaire,
ni comparaison IA valide.
