# Gestion de `QR_SIGNING_KEY`

## Fonctionnement vérifié

L'API lit la clé depuis la variable d'environnement `QR_SIGNING_KEY`. Les QR
sont signés par HMAC-SHA-256; le démarrage exige une clé d'au moins 32
caractères et refuse la valeur d'exemple en production. La valeur de modèle
dans `.env.example` n'est pas une clé de production. Ne jamais commiter `.env`
ni publier la valeur d'une clé.

En local, la clé est fournie par l'environnement (généralement un `.env`
ignoré par Git). Le diagramme d'architecture indique un Secrets Manager comme
cible de stockage des secrets de déploiement; le dépôt ne prouve pas qu'un
gestionnaire de secrets de production est effectivement configuré.

## Rotation et impact

Le service ne conserve qu'une clé active et ne met pas en œuvre de version de
clé ni de période de double vérification. La rotation de `QR_SIGNING_KEY`
rend donc invalides les QR déjà émis sous l'ancienne clé: leur signature ne
sera plus vérifiée par l'instance utilisant la nouvelle clé.

Procédure opérationnelle à appliquer lors d'une rotation autorisée:

1. Générer une nouvelle valeur aléatoire avec `openssl rand -hex 32`.
2. Mettre à jour la valeur dans le gestionnaire de secrets de l'environnement
   concerné, sans la placer dans le dépôt ou les journaux.
3. Redémarrer ou redéployer l'API avec la nouvelle valeur.
4. Pour chaque réservation payée encore concernée, récupérer un nouveau QR
   via `GET /bookings/{bookingId}/qr` et remplacer l'ancien QR affiché ou
   distribué.
5. Vérifier la signature et le scan unique dans l'environnement de test avant
   de déclarer la rotation terminée.

Cette procédure décrit l'effet du code actuel; aucune rotation réelle n'a été
effectuée ni aucune clé de production inspectée. Une rotation sans
réémission laisse les anciens QR inutilisables. Les tests de clés multiples,
de transition sans interruption et de révocation différée ne sont pas
applicables tant que le support multi-clé n'est pas implémenté.
