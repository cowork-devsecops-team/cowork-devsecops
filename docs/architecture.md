# Architecture CoWork

## 1. Schema applicatif - staging local

Les controles HTTPS et PostgreSQL TLS ont ete valides
separement en local dans les PR 56 et 57.
Leur integration complete reste a tester.

```mermaid
flowchart TB
    WEB["React Web"]
    MOB["React Native"]
    STRIPE["Stripe Sandbox - cible"]

    WEB -->|"HTTPS - flux prevu"| NGINX
    MOB -->|"HTTPS - flux prevu"| NGINX
    STRIPE -.->|"Webhook signe - cible"| NGINX

    subgraph LOCAL["Staging Docker local"]
        NGINX["Nginx - PR 56<br/>TLS 1.2 / 1.3<br/>HSTS - HTTP 308"]

        subgraph INTERNAL["Reseau Docker interne"]
            API["API Express<br/>Non-root - Read-only<br/>Rate limiting - QR"]
            DB[("PostgreSQL 16 - PR 57<br/>cowork_app - SCRAM-SHA-256<br/>TLS obligatoire")]
        end

        NGINX -->|"HTTP interne"| API
        API -.->|"TLS - integration a tester"| DB
    end

    API -.->|"Checkout - cible"| STRIPE
    API -->|"Logs JSON stdout"| LOGS["Collecte Loki - cible"]
    PROM["Prometheus - cible"] -.->|"Metrics avec jeton"| API
    LOGS -.-> GRAF["Grafana - cible"]
    PROM -.-> GRAF

    classDef tested fill:#dcfce7,stroke:#15803d,color:#14532d
    classDef implemented fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef target fill:#fef3c7,stroke:#b45309,color:#78350f,stroke-dasharray:5 5

    class NGINX,DB tested
    class API implemented
    class WEB,MOB,STRIPE,LOGS,PROM,GRAF target
```

### Legende et controles applicatifs

- Vert : controles valides localement.
- Bleu : composants implementes.
- Jaune : composants ou flux cibles.
- HTTPS : TLS 1.2 et 1.3, HSTS et redirection HTTP 308.
- PostgreSQL : TLS obligatoire, SCRAM-SHA-256,
  verification du certificat CA et du hostname.
- API non-root, lecture seule et compte SQL cowork_app.
- TRUST_PROXY=1 prepare pour le Role B.
- DATABASE_SSL=true et DATABASE_SSL_CA_FILE prepares
  pour le backend du Role B.
- JWT : access token en memoire et refresh cookie HttpOnly,
  choix cibles a confirmer.
- Stripe : signature webhook, anti-rejeu et idempotence,
  a confirmer lors de l'integration.

## 2. Schema cloud - AWS eu-west-3

Les ressources Terraform sont declarees mais non provisionnees.
Aucun compte AWS n'est disponible pour le deploiement reel.

```mermaid
flowchart TB
    DEV["Developpeurs - GitHub"]
    CI["GitHub Actions CI<br/>SAST - DAST - SCA<br/>Gitleaks - Trivy - SBOM"]
    CD["CD securise - PR 55<br/>Gates sur SHA exact<br/>Build et scan image"]
    TEST["Runner GitHub ephemere<br/>Deploiement Docker de test"]

    DEV --> CI
    CI --> CD
    CD --> TEST

    subgraph AWS["AWS eu-west-3 - non deploye"]
        OIDC["OIDC et roles IAM - PR 55"]
        ECR["ECR cowork-api<br/>Tags immuables - Scan push"]
        SM["Secrets Manager<br/>postgres-password<br/>app-db-password<br/>qr-signing-key<br/>metrics-token"]
        KMS["KMS applicative<br/>alias/cowork"]

        subgraph NETWORK["VPC par defaut - staging declare"]
            EC2["EC2 staging<br/>IMDSv2 - EBS chiffre<br/>Sans SSH"]
            APP["API et PostgreSQL<br/>Docker Compose"]
            EC2 --> APP
        end

        SSM["Systems Manager"]
        STATE[("S3 etat Terraform<br/>SSE-KMS - Versioning<br/>Verrouillage")]
        KMSSTATE["KMS dediee a l'etat"]

        KMS -->|"Chiffrement"| ECR
        KMS -->|"Chiffrement"| SM
        KMSSTATE -->|"Chiffrement"| STATE
        ECR -.->|"Image"| EC2
        SM -.->|"Secrets au demarrage"| EC2
        SSM -.->|"Administration"| EC2
        OIDC -.->|"Acces prevu"| STATE
    end

    CD -.->|"Integration AWS future"| OIDC

    subgraph TARGET["Architecture cloud cible - non implementee"]
        WAF["WAF"]
        ALB["Load Balancer HTTPS"]
        PRIVATE["Sous-reseaux prives<br/>API et base de donnees"]
        NAT["NAT - Stripe"]
        ENDPOINTS["VPC Endpoints"]
        OBS["Prometheus - Grafana - Loki"]

        WAF --> ALB --> PRIVATE
        PRIVATE --> NAT
        PRIVATE --> ENDPOINTS
        PRIVATE -.-> OBS
    end

    classDef declared fill:#dcfce7,stroke:#15803d,color:#14532d
    classDef pending fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef target fill:#fef3c7,stroke:#b45309,color:#78350f,stroke-dasharray:5 5

    class ECR,SM,KMS,EC2,SSM,STATE,KMSSTATE declared
    class CI,CD,TEST,OIDC,APP pending
    class WAF,ALB,PRIVATE,NAT,ENDPOINTS,OBS target
```

### Legende et controles cloud

- Vert : ressources declarees dans Terraform.
- Bleu : composants CI/CD et configurations applicatives.
- Jaune : architecture cible non implementee.
- ECR : chiffrement KMS, tags immuables et scan au push.
- EC2 : IMDSv2, disque chiffre, administration SSM sans SSH.
- Secrets Manager : quatre secrets applicatifs declares.
- Les valeurs des secrets ne sont pas stockees dans Terraform.
- Les secrets JWT et Stripe restent a definir.
- Etat Terraform : S3 versionne, SSE-KMS et verrouillage.
- Cle KMS de l'etat distincte de la cle applicative.
- OIDC et roles IAM prepares dans la PR 55.
- VPC privee, WAF, ALB et NAT : architecture cible.

## 3. Security gates et deploiement

Le CD securise de la PR 55 controle les resultats CI
du commit exact avant de construire et scanner l'image.

Un gate en echec bloque le deploiement.

Le deploiement de test utilise un runner GitHub ephemere,
une image verifiee et des secrets temporaires.

La demonstration complete reste a effectuer apres fusion.

## 4. Etat des contributions du Role C

| PR | Contribution | Etat |
|---|---|---|
| 45 | Infrastructure staging | Fusionnee |
| 55 | CD securise et IAM/OIDC | En attente de fusion |
| 56 | HTTPS, HSTS et Nginx | Valide localement |
| 57 | PostgreSQL TLS | Valide localement |

## 5. Limites et integration

- Aucun deploiement AWS reel ni terraform apply valide.
- Certificats locaux non emis par une autorite publique.
- HTTPS et PostgreSQL TLS testes separement.
- Connexion API vers PostgreSQL TLS a valider avec le Role B.
- Rate limiting derriere Nginx a valider avec le Role B.
- Trafic Nginx vers API en HTTP sur le reseau Docker.
- Les PR ouvertes ne sont pas considerees comme fusionnees.

## 6. Preuves

- preuves/schema-application.png
- preuves/schema-cloud.png
- preuves/staging-validation.md
- preuves/staging-tls.md (PR 56)
- preuves/postgresql-tls.md (PR 57)

Les deux schemas PNG sont generes avec Mermaid CLI 11.4.2
a partir des diagrammes de cette documentation.
