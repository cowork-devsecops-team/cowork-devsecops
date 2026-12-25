# Supervision locale : Prometheus + Grafana

Responsable : rôle D. Pratique Tier 1 n°11 « Monitoring continu ».

- **Prometheus** lit `GET /metrics` de l'API toutes les 15 secondes et vérifie les alertes (`prometheus/alerts.yml`).
- **Grafana** affiche le tableau de bord « CoWork - API » (`grafana/dashboards/cowork-api.json`).

Tout se configure tout seul au démarrage : rien à cliquer dans Grafana.

## Démarrer

Il faut Docker Desktop. Les commandes sont pour Git Bash.

**1. Lancer l'API** (à la racine du projet, dans un premier terminal) :

```bash
QR_SIGNING_KEY=$(openssl rand -hex 32) npm run dev
```

**2. Choisir le mot de passe de Grafana** (une seule fois, dans un deuxième terminal) :

```bash
cd monitoring
echo "GRAFANA_ADMIN_PASSWORD=$(openssl rand -hex 16)" > .env
cat .env
```

Le fichier `monitoring/.env` n'est jamais envoyé sur GitHub.

**3. Lancer Prometheus et Grafana :**

```bash
docker compose up -d
```

## Vérifier

| Quoi | Où | Ce qu'on doit voir |
|---|---|---|
| Prometheus lit l'API | http://localhost:9090/targets | `cowork-api` en **UP** |
| Les alertes | http://localhost:9090/alerts | 4 règles, toutes vertes (inactive) |
| Le tableau de bord | http://localhost:3001 (utilisateur `admin`, mot de passe de `.env`) | Dashboards → CoWork → **CoWork - API** |

## Simuler une attaque (preuve pour le rapport)

Un scan envoie beaucoup de requêtes vers des pages qui n'existent pas. Pour l'imiter :

```bash
for i in $(seq 1 60); do curl -s -o /dev/null http://localhost:3000/admin-$i; done
```

Dans la minute qui suit :
- le panneau **Sécurité** du tableau de bord montre un pic de « routes inconnues » ;
- l'alerte **BalayageDeRoutes** passe en rouge (FIRING) sur http://localhost:9090/alerts.

Faire une capture des deux et la ranger dans `evidence/`.

## Arrêter

```bash
docker compose down      # arrête, garde les données
docker compose down -v   # arrête et efface les données
```

## Choix de sécurité

- Les ports sont ouverts **seulement sur ce PC** (`127.0.0.1`), pas sur le réseau.
- Grafana n'a pas le mot de passe par défaut : il **refuse de démarrer** sans `GRAFANA_ADMIN_PASSWORD`.
- Inscription et accès anonyme désactivés dans Grafana.
- Versions des images **figées** (pas de `latest`), fichiers de configuration montés en **lecture seule**.
- Les métriques ne contiennent ni identifiant de réservation ni chemin réel (voir `src/metrics.ts`).
- En staging et en production, l'API exige `METRICS_TOKEN` : décommenter le bloc `authorization` dans `prometheus/prometheus.yml`.
