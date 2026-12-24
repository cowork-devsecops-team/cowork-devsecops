# Gestion des secrets (rôle C)

## Où sont les secrets
- GitHub Secrets : POSTGRES_PASSWORD, APP_DB_PASSWORD, QR_SIGNING_KEY (capture : secrets-github-actions.jpg, noms seulement).
- En local : fichier .env, ignoré par Git (.gitignore) et par Docker (.dockerignore).
- .env.example ne contient que des valeurs factices.
- Prévu : coffre du cloud et état Terraform distant chiffré (aucun secret dans le code Terraform).

## Contrôles
- gitleaks en CI (job secrets-scan, historique complet, fetch-depth: 0) : aucun résultat (capture : gitleaks-sans-resultat.jpg).
- Trivy configuration (Dockerfile, docker-compose) : aucun résultat HIGH ou CRITICAL (rapports/trivy/trivy-config.json).
- Image : aucun fichier .env dans /app (capture : image-sans-env.jpg).
- docker-compose.yml refuse de démarrer si un secret manque (syntaxe :? sur les variables).

## Incident évité
Des valeurs de test générées pendant la mise en place ont été exposées dans une conversation. Elles ont été considérées comme compromises, jamais utilisées, et régénérées. Règle retenue : un secret exposé est remplacé, même en environnement de test.
