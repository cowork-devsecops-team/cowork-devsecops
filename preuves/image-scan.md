# Scan de l'image Docker

- **Pratique :** scan de vulnérabilités (8)
- **Outil :** Trivy
- **Intégration :** job `image-scan` dans `security-scans.yml`, PR #41
- **Scan initial :** Trivy a détecté trois vulnérabilités HIGH/CRITICAL liées à `node-tar` : `CVE-2026-140250`, `CVE-2026-140251` et `CVE-2026-140252`.
- **Corrections apportées :**
  - Suppression de npm et Corepack de l'image finale afin de ne pas embarquer ces composants et leurs dépendances inutiles.
  - Mise à jour des paquets Alpine `busybox`, `busybox-binsh` et `ssl_client`.
- **Règle CI :** échec sur les vulnérabilités HIGH/CRITICAL corrigibles (`ignore-unfixed: true`).
- **Scan final :** aucune vulnérabilité HIGH/CRITICAL bloquante détectée après correction lors du scan local final.
- **Résultat CI :** https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51310148369/job/158506924618
- **Captures :**
  - **Avant :** ancien échec Trivy (`image-scan-avant.jpg`).
  - **Après :** job `image-scan` réussi (`image-scan-apres.jpg`).
