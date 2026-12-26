# Démonstrations de sécurité — rôle B

Les branches `vuln/*` sont des démonstrations locales isolées. Elles ne doivent
jamais être fusionnées dans `main`, poussées ni déployées.

## IDOR sur les réservations

- Branche vulnérable : `vuln/idor-demo`, commit
  `9c3f21facb47b6c17b45fa0e4121909663980c5b`.
- Défaut démontré : retrait du contrôle de propriété sur la lecture d'une
  réservation et la délivrance de son QR.
- Preuve avant : `preuves/vuln-demos/idor-avant-bookings-tests.log` sur cette
  branche; 3 tests échouent car un autre utilisateur reçoit HTTP 200 au lieu
  du HTTP 404 attendu.
- Preuve après : `preuves/vuln-demos/idor-apres-bookings-tests.log`; 31 tests
  passent, dont les assertions qui masquent une réservation appartenant à un
  autre utilisateur.

## Rejeu de QR

- Branche vulnérable : `vuln/qr-replay-demo`, commit de neutralisation
  `2c7ae4ae727dd462f370605618c6f6ca66c688d4`.
- Défaut démontré : `markUsed` accepte toujours le même `jti`.
- Preuve avant : `preuves/vuln-demos/qr-replay-avant-tests.log`, générée en
  exécutant le test dans un worktree détaché à ce commit vulnérable; 1 test
  échoue et 11 passent, car le rejeu est accepté.
- Le journal historique ajouté au commit
  `e0fb8266f3e46ea52b8a0e883db2fbf6bc7c1d92` est conservé sur la branche de
  démonstration. Ce commit contient encore le contrôle anti-rejeu; il n'est
  donc pas utilisé comme snapshot du code vulnérable.
- Preuve après : `preuves/vuln-demos/qr-replay-apres-tests.log`; 12 tests
  passent, dont l'acceptation du premier scan et le refus du rejeu.
- La suite PostgreSQL vérifie aussi le flux réservation payée → QR signé →
  premier scan accepté → rejeu refusé, avec une seule ligne dans `qr_scans`.

## Double réservation concurrente

- Preuve après : `preuves/vuln-demos/double-booking-apres-tests.log`; le test
  PostgreSQL 16 confirme qu'une seule de deux insertions concurrentes aboutit.
- Le test d'intégration compare les réponses HTTP (`201` et `409`) et vérifie
  aussi qu'une seule ligne correspondant au créneau a été persistée.
- Statut de la démonstration avant : absente. Aucun test échouant sur une
  version vulnérable ni branche `vuln/*` correspondante n'a été trouvé.
- La recherche d'historique dans les refs accessibles ne trouve aucun état de
  schéma antérieur : le fichier officiel initial et `no_double_booking` ont
  été introduits ensemble dans `5259628`; aucune version antérieure du
  repository PostgreSQL de réservations n'apparaît dans `git log --all`.
  Une reproduction ne peut donc pas être présentée comme une preuve
  historique sans source pré-correction vérifiable.
- Procédure préparée, non exécutée : obtenir d'Asmaa l'accord explicite et une
  source de schéma pré-correction vérifiable; créer ensuite un conteneur
  PostgreSQL jetable, limité à `127.0.0.1`, avec un nom et une base dédiés,
  initialisés exclusivement depuis cette source approuvée. Utiliser deux
  clients et deux utilisateurs, synchroniser les tentatives sur le même
  créneau, puis conserver les réponses et le nombre de lignes réellement
  persistées. Comparer avec le test After ci-dessous. Ne jamais utiliser ni
  modifier la base officielle, `db/init`, ou `no_double_booking`.
- Après : `npm run test:integration -- --testNamePattern=utilise.*no_double_booking`
  lance le test sur le PostgreSQL éphémère créé par `tests/integration/setup.ts`
  avec le schéma officiel monté en lecture seule. La sortie ne sera mise à
  jour comme preuve qu'après exécution réelle.
- Aucun scénario Before, branche vulnérable ou preuve Before n'est créé avant
  l'accord d'Asmaa et la disponibilité d'une source de référence authentique.

Les journaux après sont des sorties de commandes exécutées localement dans le
worktree, pas des résultats GitHub Actions. Les journaux avant restent sur
leurs branches de démonstration; aucune branche vulnérable n'a été modifiée.
