# Architecture CoWork

Mise a jour : 26 decembre 2026 (Role C).

Le cloud effectivement deploye est **Azure** (region Spain Central,
groupe `rg-cowork-staging`). La cible AWS d'origine (PR #24) est conservee
en section 4 a titre historique : elle n'est pas provisionnee.

Legende des statuts utilisee dans les schemas :

- **actif** : deploye et verifie sur le staging Azure ;
- **en attente** : prevu, non deploye ou non verifie de bout en bout ;
- les composants des Roles A et D sont indiques sans etre presentes comme actifs.

## 1. Schema applicatif (staging Azure)

```mermaid
flowchart LR
  subgraph Clients["Clients (zone non fiable)"]
    Web["Front web React<br/>(Role A, en attente)"]
    Mobile["App mobile React Native<br/>(Role A, en attente)"]
    Admin["Poste admin<br/>(IP autorisee par NSG)"]
  end

  subgraph VM["VM vm-cowork-staging (Docker)"]
    subgraph FE["Reseau Docker frontend"]
      Nginx["Nginx UID 101, rootfs RO<br/>443 -> 8443<br/>TLS 1.2/1.3 + HSTS"]
    end
    subgraph BE["Reseau Docker backend (internal)"]
      API["API Express UID 1000, rootfs RO<br/>(frontend + backend)"]
      DB[("PostgreSQL 16 UID 70<br/>role cowork_app<br/>volume pgdata")]
    end
  end

  Web -->|"HTTPS (CA privee)"| Nginx
  Mobile -->|"HTTPS (CA privee)"| Nginx
  Admin -->|"HTTPS 443"| Nginx
  Nginx -->|"HTTP interne"| API
  API -->|"SQL TLS 1.3, CA verifiee<br/>moindre privilege"| DB
  API -.->|"QR HMAC-SHA-256, anti-rejeu qr_scans<br/>(Role B, actif)"| DB
  API -.->|"/metrics, Bearer token<br/>401 sans token valide"| Obs["Prometheus / Grafana / Loki<br/>(Role D, en attente)"]
  API -.->|"Auth JWT (Role A, en attente)"| Auth["Validation identite"]
  API -.->|"Checkout + webhook signe<br/>(Role A, en attente)"| Stripe["Stripe sandbox"]
```

Frontieres de confiance :

1. **Internet -> Nginx** : seule entree, port 443, filtree par NSG sur
   l'IP admin, TLS 1.2 minimum, HSTS `max-age=31536000`.
2. **Nginx -> API** : reseau Docker `frontend`. L'API ne publie aucun port.
3. **API -> PostgreSQL** : reseau Docker `backend` marque `internal`
   (pas de sortie Internet). TLS 1.3 obligatoire, connexion en clair et CA
   inconnue refusees. PostgreSQL ne publie aucun port.
4. **Donnees de paiement** : aucune donnee de carte n'est stockee par CoWork ;
   le paiement est delegue a Stripe sandbox (Role A, non deploye).

Flux de logs : les conteneurs ecrivent sur stdout (JSON pour l'API), collectes
par le daemon Docker de la VM. L'acheminement vers Loki (Role D) n'est pas
deploye sur le staging.

## 2. Schema cloud Azure et chaine CI/CD

```mermaid
flowchart TB
  subgraph GH["GitHub cowork-devsecops-team/cowork-devsecops"]
    Main["Branche main protegee<br/>PR + checks obligatoires"]
    CI["CI, SAST, DAST, secrets,<br/>security-scans, terraform<br/>(16 jobs sur le SHA)"]
    CD["Secure CD (workflow_dispatch, main)<br/>gates -> build+Trivy -> test runner"]
    Env["Environnement staging<br/>branches autorisees + reviewer"]
  end

  subgraph Entra["Microsoft Entra ID"]
    FIC["Federated credential github-staging<br/>sub = repo:...:environment:staging"]
    UAMI["Identite id-cowork-github-staging<br/>(user-assigned)"]
  end

  subgraph RG["rg-cowork-staging (Spain Central)"]
    ACR["ACR acrcoworke44eea00df2c<br/>Basic, admin off, pull anonyme off"]
    KV["Key Vault kvcoworke44eea00df2c<br/>RBAC, purge protection"]
    subgraph Net["VNet / subnet + NSG"]
      NSG["NSG : 443 depuis IP admin /32<br/>Deny-All-Inbound, pas de SSH"]
      VMx["VM vm-cowork-staging<br/>identite SystemAssigned"]
    end
    PIP["IP publique"]
  end

  subgraph TFS["Groupe state Terraform"]
    SA["Storage Account state distant<br/>chiffre, versioning, lock blob<br/>acces Entra ID (pas de cle)"]
  end

  Main --> CI --> CD
  CD -->|"jobs publish-acr / deploy-azure"| Env
  Env -->|"jeton OIDC (id-token: write)"| FIC --> UAMI
  UAMI -->|"AcrPush (scope ACR)"| ACR
  UAMI -->|"role CoWork Staging VM Deployment<br/>read + runCommand (scope VM)"| VMx
  VMx -->|"AcrPull, images @sha256"| ACR
  VMx -->|"Key Vault Secrets User"| KV
  PIP --- NSG --- VMx
  Dev["Poste admin : Terraform + az CLI<br/>dans Docker"] -->|"az login, state lock"| SA
```

Identites et droits :

| Identite | Droit | Portee |
|---|---|---|
| `id-cowork-github-staging` (OIDC) | AcrPush | ACR uniquement |
| `id-cowork-github-staging` (OIDC) | `virtualMachines/read`, `runCommand/action` | VM staging uniquement |
| Identite managee de la VM | AcrPull | ACR uniquement |
| Identite managee de la VM | Key Vault Secrets User | Key Vault staging |
| Administrateur | Key Vault Secrets Officer (gestion separee) | Key Vault staging |

L'identite OIDC n'a ni Owner, ni Contributor, ni acces direct au Key Vault.
Run Command permet toutefois d'executer du code root sur la VM : la protection
de `main` et de l'environnement `staging` fait partie du controle.

Etat : l'identite OIDC, son credential federe et ses 2 attributions sont
**crees** depuis le 26/12/2026 (5 ajouts, 0 modification, 0 destruction,
aucune derive). L'authentification reelle depuis GitHub reste a prouver au
premier Secure CD.

## 3. Stockage et chiffrement

| Donnee | Emplacement | Protection |
|---|---|---|
| Base PostgreSQL | Volume Docker `cowork-staging_pgdata` (disque VM) | Proprietaire 70:70, mode 700 ; chiffrement disque gere par Azure |
| Secrets applicatifs et DB | Key Vault | Lus au deploiement par l'identite managee, jamais dans Git, l'image ou le state |
| Cles TLS Nginx et PostgreSQL | VM | Mode 600, proprietaires 101 et 70 |
| State Terraform | Blob Storage dedie | Chiffre, verrouillage par lease, acces RBAC |
| Images | ACR | Referencees par digest `@sha256` |

## 4. Historique : cible AWS (non deployee)

Schema produit dans la PR #24. Les fichiers `infra/main.tf` (KMS, ECR,
Secrets Manager) restent dans le depot sans etre provisionnes. Toute reprise
AWS demande une decision d'equipe et une migration de state.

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
