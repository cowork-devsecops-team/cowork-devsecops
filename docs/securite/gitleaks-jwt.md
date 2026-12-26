# Analyse Gitleaks â€” JWT de dÃ©monstration dans les preuves

Scan rÃ©el exÃ©cutÃ© le 21/12/2026 via Docker (`zricethezav/gitleaks:v8.18.4`,
`detect --redact`) sur `integration/role-b-main` : **123 commits, 2 findings**.

## Findings

| Fichier | Commit | Atteignable depuis `integration/role-b-main` ? | Contenu |
|---|---|---|---|
| `preuves/auth/step2/sqli-before.txt` | `9b289ab` (Mohamed, 2026-12-20) | **OUI** | JWT rÃ´le `user`, `iat=2026-12-20T07:37:45Z`, `exp=2026-12-20T08:37:45Z` â†’ **expirÃ©** |
| `preuves/auth/step3/jwt-response-before.txt` | `569fc97` (Mohamed, 2026-12-20) | NON (uniquement `vuln/step3-xss-jwt`) | JWT rÃ´le `user`, `exp=2026-12-20T13:22:23Z` â†’ **expirÃ©** |

## InterprÃ©tation

- Les deux JWT sont des **jetons de dÃ©monstration** gÃ©nÃ©rÃ©s lors des branches
  `vuln/*` (step2 SQLi, step3 XSS/JWT), avec une durÃ©e de vie d'1 heure et un
  `role=user` non privilÃ©giÃ©. Les deux sont **expirÃ©s** Ã  ce jour.
- `sqli-before.txt` est atteignable depuis `integration/role-b-main`
  (commit `9b289ab` ancÃªtre de `74ca513`) : le job `secrets-scan` de la CI
  (checkout `fetch-depth: 0`) **le dÃ©tectera et fera Ã©chouer le gate** sur la
  PR #42 â€” c'est trÃ¨s probablement la cause du blocage Gitleaks constatÃ©.
- `jwt-response-before.txt` n'est pas dans l'historique de la PR #42 : pas de
  impact sur cette PR (mais il redeviendra visible si `vuln/step3` Ã©tait un
  jour fusionnÃ©e â€” elle ne doit jamais l'Ãªtre).

## Options (dÃ©cision de Mohamed â€” NE PAS trancher seul)

1. **`.gitleaksignore` ciblÃ©** : ajouter l'empreinte unique
   `9b289abdfddd99796394324d9e89f1040d007825:preuves/auth/step2/sqli-before.txt:jwt:1`
   avec commentaire Â« JWT de dÃ©mo expirÃ©, branche vuln, preuve pÃ©dagogique Â».
   CiblÃ© (une seule empreinte), pas d'allowlist globale. Le fichier
   `.gitleaksignore` devra Ãªtre commitÃ© par Mohamed ou sur son accord.
2. **Purger le fichier de l'historique** : `git filter-repo`/BFG â€”
   **dÃ©conseillÃ©** : rÃ©Ã©criture d'historique partagÃ©e, interdit sans accord
   explicite, et la preuve pÃ©dagogique a de la valeur.
3. **Ne rien faire** : secrets-scan reste rouge sur PR #42 tant que le
   commit est dans la branche.

## Recommandation

Option 1, **aprÃ¨s confirmation de Mohamed** que le JWT est bien un jeton de
dÃ©mo sans valeur (clÃ© de signature de dÃ©mo, environnement local). La
vÃ©rification d'expiration a Ã©tÃ© faite cÃ´tÃ© payload (exp dÃ©passÃ©) ; la clÃ© de
signature utilisÃ©e n'est pas dans le dÃ©pÃ´t.

## MÃ©thode reproductible

```bash
docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:v8.18.4 \
  detect --source /repo --redact --verbose
```
