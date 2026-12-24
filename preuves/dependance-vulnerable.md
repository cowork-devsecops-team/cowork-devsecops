# Demonstration de detection d'une dependance vulnerable

## 1. Objectif

Verifier que les scanners de securite du projet detectent une dependance vulnerable ajoutee volontairement, puis constater le resultat apres sa suppression.

Cette demonstration a ete realisee sur une branche dediee. La PR de demonstration n'a pas vocation a etre fusionnee.

## 2. Environnement de test

- **Dependance ajoutee :** `lodash`
- **Version vulnerable utilisee :** `4.17.15`
- **Branche de demonstration :** `vuln/dependance`
- **Pull Request :** [#43](https://github.com/cowork-devsecops-team/cowork-devsecops/pull/43)
- **Commit d'ajout :** `4496d4c`
- **Commit de correction :** `d2c1eb0`

## 3. Resultats avant correction

L'ajout de `lodash@4.17.15` a entraine les detections suivantes :

- **npm-audit :** une vulnerabilite HIGH detectee.
- **OSV-Scanner :** cinq vulnerabilites connues concernant lodash (3 HIGH et 2 MEDIUM).
- **Trivy :** quatre vulnerabilites HIGH detectees dans le systeme de fichiers.
- **Image Docker :** quatre vulnerabilites HIGH detectees dans la dependance lodash integree a l'image.

Les CVE relevees par Trivy incluent notamment :

- `CVE-2020-8203`
- `CVE-2021-23337`
- `CVE-2026-4800`

Les quatre controles `npm-audit`, `osv-scanner`, `trivy` et `image-scan` ont echoue lors de cette premiere execution.

### Captures avant correction

- Resultat general : `dependance-avant-resultats.png.jpg`
- npm-audit : `dependance-avant-npm-audit.png.jpg`
- OSV-Scanner : `dependance-avant-osv.png.jpg`
- Trivy : `dependance-avant-trivy.png.jpg`
- Scan de l'image : `dependance-avant-image-scan.png.jpg`

## 4. Correction appliquee

La dependance vulnerable a ete supprimee avec la commande :

`npm uninstall lodash --ignore-scripts`

La commande a ete executee dans un conteneur Docker Node.js, car npm n'etait pas installe directement sur Windows.

La verification `npm ls lodash` a retourne `(empty)`, confirmant que lodash n'etait plus une dependance installee.

Les fichiers `package.json` et `package-lock.json` ont ete mis a jour. La correction a ete enregistree dans le commit `d2c1eb0`.

## 5. Resultats apres correction

Apres le nouveau push, les quatre controles initialement en echec sont passes :

- `npm-audit` : reussi.
- `osv-scanner` : reussi.
- `trivy` : reussi.
- `image-scan` : reussi.

Les autres controles CI, SAST, secrets et SBOM etaient egalement reussis.

**Resultat GitHub : 13 checks reussis.**

### Captures apres correction

- Resultat general : `dependance-apres-resultats.png.jpg`
- npm-audit : `dependance-apres-npm-audit.png.jpg`
- OSV-Scanner : `dependance-apres-osv.png.jpg`
- Trivy : `dependance-apres-trivy.png.jpg`
- Scan de l'image : `dependance-apres-image-scan.png.jpg`

## 6. Conclusion

Cette demonstration confirme que les scanners integres au pipeline CI detectent la dependance vulnerable lorsqu'elle est presente, y compris lorsqu'elle est integree a l'image Docker.

Apres sa suppression, les quatre controles concernes sont redevenus reussis.

La PR #43 est une demonstration de securite et doit rester non fusionnee. La presente preuve documentaire est publiee separement.
