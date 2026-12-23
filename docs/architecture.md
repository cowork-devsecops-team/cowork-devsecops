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
