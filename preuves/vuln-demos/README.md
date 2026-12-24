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
  `2c7ae4ae727dd462f370605618c6f6ca66c688d4`; le journal avant est au commit
  `e0fb8266f3e46ea52b8a0e883db2fbf6bc7c1d92`.
- Défaut démontré : `markUsed` accepte toujours le même `jti`.
- Preuve avant : `preuves/vuln-demos/qr-replay-avant-tests.log` sur cette
  branche; le test constate que le rejeu n'est pas refusé.
- Preuve après : `preuves/vuln-demos/qr-replay-apres-tests.log`; 12 tests
  passent, dont l'acceptation du premier scan et le refus du rejeu.
- La suite PostgreSQL vérifie aussi le flux réservation payée → QR signé →
  premier scan accepté → rejeu refusé, avec une seule ligne dans `qr_scans`.

## Double réservation concurrente

- Preuve après : `preuves/vuln-demos/double-booking-apres-tests.log`; le test
  PostgreSQL 16 confirme qu'une seule de deux insertions concurrentes aboutit.
- Statut de la démonstration avant : absente. Aucun test échouant sur une
  version vulnérable ni branche `vuln/*` correspondante n'a été trouvé.
- Blocage : une preuve avant fidèle nécessite un schéma de démonstration
  isolé représentant l'état vulnérable antérieur sans modifier ni contourner
  le schéma officiel ou `no_double_booking`, qui appartiennent au rôle C.
  Demander l'accord d'Asmaa avant de créer ce schéma ou l'infrastructure de
  démonstration. Aucune preuve avant n'est présentée tant que cet accord
  manque.

Les journaux après sont des sorties de commandes exécutées localement dans le
worktree, pas des résultats GitHub Actions. Les journaux avant restent sur
leurs branches de démonstration; aucune branche vulnérable n'a été modifiée.
