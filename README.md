# cowork-devsecops
AI-Augmented DevSecOps Pipeline for a Secure Workspace Booking Platform — Express.js, React, React Native, Stripe Sandbox, and Cloud.

## Configuration (variables d'environnement)

Toutes les variables sont validées au démarrage par Zod (`src/config.ts`) ; une valeur invalide empêche le serveur de démarrer (fail-closed).

| Variable | Défaut local | Rôle |
|---|---|---|
| `NODE_ENV` | `development` | `development` / `test` / `production` ; en production, `DATABASE_URL` devient obligatoire et la clé QR d'exemple est refusée |
| `PORT` | `3000` | Port d'écoute HTTP |
| `CORS_ORIGINS` | `http://localhost:5173` | Origines autorisées, séparées par des virgules, jamais `*` |
| `QR_SIGNING_KEY` | — | Clé HMAC des QR (≥ 32 caractères, générer avec `openssl rand -hex 32`) |
| `TRUST_PROXY` | `0` | Nombre de proxys inverses de confiance (`app.set("trust proxy")`). Entier ≥ 0. Derrière un reverse proxy unique : `1` ; sinon les limites de débit voient l'IP du proxy et non celle du client |
| `DATABASE_URL` | absente | `postgres://` ou `postgresql://` uniquement. Absente = mode local sans base (anti-rejeu QR en mémoire) |
| `DATABASE_SSL` | `false` | TLS PostgreSQL. `true` exige `DATABASE_URL` et active `ssl: { rejectUnauthorized: true }` sur le Pool (certificat serveur vérifié, jamais désactivé) |
| `DATABASE_SSL_CA_FILE` | absente | Chemin d'un PEM de CA privée passé au Pool via `ssl.ca` quand le certificat du serveur n'est pas émis par une CA publique reconnue par Node.js. Exige `DATABASE_SSL=true` et `DATABASE_URL`. Chaque bloc `BEGIN/END CERTIFICATE` est réellement parsé en X.509 (`node:crypto`) : bundle multi-certificats accepté ; fichier vide, sans bloc complet, au corps Base64 invalide, tronqué ou non parsable → démarrage refusé, contenu jamais affiché. Sans la variable : CA publiques Node.js ; `rejectUnauthorized: true` dans tous les cas |

**Paramètres TLS interdits dans `DATABASE_URL`** : `sslmode`, `ssl`, `sslcert`, `sslkey`, `sslrootcert`, `sslnegotiation` sont refusés au démarrage, y compris `sslmode=verify-full`. Raison : plusieurs de ces valeurs (`sslmode=require`, `prefer`, `allow`, `disable`, `ssl=true|false`) activent ou coupent TLS sans garantir la vérification du certificat, ce qui contournerait `DATABASE_SSL`. Le TLS se pilote uniquement par `DATABASE_SSL` et `DATABASE_SSL_CA_FILE`, toujours avec vérification stricte.

Voir `.env.example` pour un modèle ; ne jamais commiter `.env`.

Voir aussi [la gestion de la clé de signature QR](docs/securite/qr-signing-key.md).

## Documentation et preuves Role B

- [Rapport et état des pratiques DevSecOps](docs/securite/role-b-report.md)
- [Matrice de contrôle d'accès](docs/securite/role-b-access-control-matrix.md)
- [Cartographie OWASP](docs/securite/role-b-owasp-mapping.md)
- [Préparation des intégrations dépendant des autres rôles](docs/securite/role-b-integration-readiness.md)
- [Durées CI et limites de mesure](docs/securite/pipeline-perf.md)
- [Démonstrations de sécurité et preuves](preuves/vuln-demos/README.md)
