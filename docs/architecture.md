# Architecture CoWork

## 1. Schema applicatif (flux a valider avec le role A)

```mermaid
flowchart LR
  Web["Front web React"] -->|"HTTPS + JWT"| API["API Express"]
  Mobile["App mobile React Native"] -->|"HTTPS + JWT"| API
  API -->|"SQL, compte cowork_app"| DB[("PostgreSQL")]
  API -->|"Checkout sandbox"| Stripe["Stripe sandbox"]
  Stripe -->|"Webhook signe"| API
  API -->|"logs JSON, metriques"| Obs["Prometheus, Grafana, Loki"]
```

## 2. Schema cloud (AWS eu-west-3, cible)

Dans `infra/main.tf` aujourd'hui : KMS, ECR, Secrets Manager. Le reste est la cible.

```mermaid
flowchart TB
  Internet(("Internet")) -->|"HTTPS, TLS 1.2 minimum"| LB["Load balancer (cible)"]
  subgraph VPC["VPC (cible)"]
    subgraph Pub["Sous-reseau public"]
      LB
    end
    subgraph Priv["Sous-reseaux prives"]
      API["Conteneur API, non root, lecture seule"]
      DB[("PostgreSQL, connexion chiffree")]
    end
  end
  LB --> API
  API -->|"cowork_app, droits minimaux"| DB
  ECR["ECR cowork-api, scan a chaque push"] -.->|"image"| API
  SM["Secrets Manager : postgres, app-db, qr-signing-key"] -.->|"secrets au demarrage"| API
  KMS["Cle KMS alias/cowork"] -.->|"chiffre"| SM
  KMS -.->|"chiffre"| ECR
  S3["Bucket S3 etat Terraform, chiffre (bootstrap)"] -.- KMS
```
## Schéma cloud

```mermaid
flowchart TB
  U["Client web et mobile"] -->|"HTTPS, TLS 1.2 minimum"| WAF["WAF (cible)"]
  STRIPE["Stripe"] -->|"webhook signé"| WAF
  WAF --> ALB["Load balancer public (cible)"]
  subgraph VPC["VPC (cible)"]
    subgraph PUB["Sous-réseaux publics"]
      ALB
      NAT["Passerelle NAT (cible)"]
    end
    subgraph PRIV["Sous-réseaux privés"]
      API["Conteneur API non-root, lecture seule"]
      OBS["Prometheus, Grafana, Loki (accès restreint, non exposés par le LB)"]
    end
    subgraph DBNET["Sous-réseau privé base, sans route Internet"]
      DB[("PostgreSQL, compte cowork_app")]
    end
    VPCE["VPC Endpoints : ECR, Secrets Manager, S3"]
  end
  ALB -->|"HTTP interne, groupe de sécurité limité au LB"| API
  API -->|"SQL chiffré TLS (cible)"| DB
  OBS -.->|"collecte stdout et /metrics"| API
  API --> VPCE
  VPCE --> ECR[("ECR chiffré KMS, scan à chaque push")]
  VPCE --> SM["Secrets Manager : postgres, app-db, qr-signing, jwt-signing, jwt-refresh, stripe-api, stripe-webhook"]
  API --> NAT --> STRIPE
  KMS["Clé KMS alias/cowork"] -.->|"chiffre"| ECR
  KMS -.->|"chiffre"| SM
  TFSTATE[("Bucket S3 état Terraform : SSE-KMS, versioning, verrou")] -.- KMS
  classDef done fill:#d4edda,stroke:#2e7d32
  classDef target fill:#fff3cd,stroke:#b58900,stroke-dasharray: 5 5
  class KMS,ECR,SM,TFSTATE done
  class WAF,ALB,NAT,VPCE,OBS,DB target
```

## Schéma applicatif

```mermaid
flowchart LR
  WEB["React web"] -->|"JWT accès en mémoire, refresh en cookie HttpOnly"| API["API Express"]
  MOB["Application mobile"] -->|"HTTPS, jeton en stockage sécurisé"| API
  STRIPE["Stripe"] -->|"webhook signé, anti-rejeu, idempotence"| API
  API -->|"SQL, compte cowork_app"| DB[("PostgreSQL")]
  API -->|"logs JSON sur stdout"| LOKI["Loki"]
  PROM["Prometheus"] -->|"scrape /metrics"| API
  PROM --> GRAF["Grafana"]
  LOKI --> GRAF
```

## Choix et limites

**Déjà dans le code** : clé KMS (`alias/cowork`), dépôt ECR chiffré avec scan à chaque push, Secrets Manager (postgres, app-db, qr-signing-key, jwt-signing-key, jwt-refresh-secret, stripe-api-key, stripe-webhook-secret), compte SQL `cowork_app` à droits minimaux, conteneur API non-root en lecture seule, backend S3 chiffré avec `use_lockfile` (déclaré, non appliqué), gates CI (Trivy, gitleaks, OSV-Scanner).

**Cible, pas encore déployée** : VPC avec sous-réseaux publics et privés, load balancer, WAF, passerelle NAT (Stripe) et VPC Endpoints (ECR, Secrets Manager, S3), base PostgreSQL dans un sous-réseau privé dédié sans route Internet, connexion chiffrée vers la base, Prometheus/Grafana/Loki dans le cloud.

**Flux et choix** :
- TLS 1.2 minimum terminé au load balancer ; load balancer vers API en HTTP dans le sous-réseau privé, groupe de sécurité limité au load balancer. `trust proxy` (un proxy) à configurer dans `src/app.ts`.
- L'API écrit ses logs JSON sur stdout ; Loki collecte. Grafana et `/metrics` ne sont pas exposés par le load balancer.
- Webhooks Stripe : signature vérifiée avec fenêtre anti-rejeu et clé d'idempotence.
- Jetons : rafraîchissement en cookie HttpOnly, accès en mémoire, jamais dans `localStorage`.
- Rotation des secrets à planifier ; rôle IAM de la tâche à moindre privilège.