# Analyse des scans du 19/12/2026 (run security-scans #3, PR #14)

- npm audit (production) : aucune vulnÃ©rabilitÃ© HIGH ou plus.
- Trivy (dÃ©pendances et configuration) : aucun rÃ©sultat HIGH ou CRITICAL.
- OSV-Scanner : 13 vulnÃ©rabilitÃ©s sur 6 paquets, toutes en dÃ©pendances de dÃ©veloppement
  (1 Critical et 2 High sur cross-spawn, 10 Medium sur glob et minimatch).
- Impact : ces paquets ne sont pas dans l'image de production (npm prune --omit=dev).
- DÃ©cision : mettre Ã  jour cross-spawn (correctif 7.1.1) ; glob et minimatch demandent
  un changement de version majeure, traitÃ©s comme risque acceptÃ© documentÃ© (dev uniquement, Medium).
- preuves/rapports/ : rapports du run #5 (après correction).
- preuves/avant-*.jpg : captures du run #3 (avant : 13 vulnérabilités).
