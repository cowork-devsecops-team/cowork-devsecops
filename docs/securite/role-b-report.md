# Rapport Role B — sections 7 et 8

État documentaire construit à partir des fichiers et vérifications disponibles
sur `integration/role-b-followups` au HEAD `9c2a4d9`. Il ne remplace pas un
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

### Intégration et détection

Au dernier contrôle de `gh pr checks 61`, la PR #61 est ouverte sur le HEAD
`9c2a4d9`. Les contrôles unitaires, PostgreSQL d'intégration, lint, OpenAPI,
Semgrep, CodeQL et scans de dépendances réussissent. `gitleaks` et
`secrets-scan` échouent encore sur des détections JWT historiques dans deux
preuves; leur nature doit être confirmée par Mohamed. Aucun secret n'est
reproduit, aucune exception n'a été ajoutée et aucun scanner n'a été désactivé.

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
