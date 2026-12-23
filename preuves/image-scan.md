# Scan de l'image Docker

- **Pratique :** scan de vulnérabilités (8)
- **Outil :** Trivy
- **Intégration :** job `image-scan` dans `security-scans.yml`, PR #41
- **Règle :** échec sur HIGH/CRITICAL avec correctif (`ignore-unfixed: true`)
- **Détection :** aucune vulnérabilité HIGH/CRITICAL bloquante détectée lors du scan local final.
- **Résultat :** https://github.com/cowork-devsecops-team/cowork-devsecops/actions/runs/51310148369/job/158506924618
- **Correction :** mise à jour des paquets Alpine `busybox`, `busybox-binsh` et `ssl_client`, suppression de npm et Corepack de l'image finale.
- **Captures :**
  - **Avant :** capture de l'ancien échec Trivy (`image-scan-avant.jpg`).
  - **Après :** capture du job `image-scan` réussi (`image-scan-apres.jpg`).
