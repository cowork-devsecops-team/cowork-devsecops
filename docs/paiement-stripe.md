# Paiement avec Stripe Checkout (proposition pour A, à valider avec B)

Décision d'équipe : le paiement se fait avec **Stripe en mode test**, et le client tape une **carte de test**.
On propose **Stripe Checkout** : c'est Stripe qui affiche la page de paiement. Avantages :

- **une seule route** pour le site web et l'application mobile ;
- la carte bancaire ne passe **jamais** par nos serveurs ni par nos applications ;
- pas de bibliothèque Stripe à intégrer dans l'application mobile.

## Le parcours

1. Le client appuie sur **Payer** (web ou mobile).
2. L'application appelle `POST /bookings/{id}/payment` avec l'en-tête `Idempotency-Key`.
3. Le serveur crée une **session Stripe Checkout** et répond `status: "pending"` + `checkoutUrl`.
4. L'application ouvre `checkoutUrl` : le client tape la carte de test sur la page de Stripe.
5. Stripe appelle notre **webhook** `POST /payments/webhook` (`checkout.session.completed`).
6. Le serveur vérifie la signature, puis passe la réservation à **`paid`**.
7. L'application, qui interroge `GET /bookings/{id}`, voit `paid` et affiche le QR (B).

## Ce que doit faire le serveur (rôle A)

**`POST /bookings/{id}/payment`**
- Vérifier que la réservation appartient à l'utilisateur (**404** sinon, pas 403, pour rester cohérent avec
  la route QR de B) et qu'elle est `pending` (409 sinon).
- **Une seule session ouverte par réservation** : si une session non expirée existe déjà, renvoyer la même
  `checkoutUrl`, quelle que soit la clé. Sinon le client peut payer deux fois (cas trouvé par le simulateur
  mobile, voir `tests/mobile-simulateur.test.ts`).
  **Attention aux requêtes simultanées** (relecture B) : lire puis écrire en deux temps ne suffit pas, deux
  requêtes qui arrivent en même temps peuvent toutes les deux lire « pas de session » et donc en créer deux.
  Il faut que la lecture + l'écriture se fassent dans **une seule transaction en base**, avec un verrou sur
  la ligne de la réservation (`SELECT ... FOR UPDATE` ou équivalent selon la base utilisée par C), en plus de
  l'`Idempotency-Key` envoyée à Stripe (qui protège seulement contre les clics répétés, pas contre deux
  requêtes différentes en parallèle).
- Créer la session avec le **prix lu en base** (`priceCents` de la réservation), jamais depuis la requête :
  `mode: "payment"`, `line_items` avec `price_data` (devise et montant de la réservation), `quantity: 1`,
  `client_reference_id` ou `metadata.bookingId` = id de la réservation, `success_url` et `cancel_url` vers
  des pages du site web.
- Transmettre la clé à Stripe : `stripe.checkout.sessions.create(params, { idempotencyKey })`.
- Répondre `{ id, bookingId, amountCents, status: "pending", checkoutUrl: session.url }`.

**`POST /payments/webhook`**
- Lire le **corps brut** (`express.raw`) et vérifier la signature avec
  `stripe.webhooks.constructEvent(corps, en-tête Stripe-Signature, STRIPE_WEBHOOK_SECRET)` ; 400 sinon.
- Sur `checkout.session.completed` avec `payment_status === "paid"` : vérifier que le montant et la devise
  correspondent à la réservation, puis la passer à `paid` **seulement si elle est encore `pending`**
  (Stripe peut envoyer le même événement plusieurs fois).
- **Ne jamais** passer une réservation à `paid` parce que le client est arrivé sur la `success_url` :
  n'importe qui peut ouvrir cette adresse.

**Secrets**
- `STRIPE_SECRET_KEY` (`sk_test_...`) et `STRIPE_WEBHOOK_SECRET` (`whsec_...`) : dans `.env` (jamais commité)
  et dans les secrets GitHub, jamais dans le code. Les applications n'en ont pas besoin.
- Vérifier que la devise `MAD` est acceptée par le compte Stripe de test ; sinon utiliser `EUR` partout.

**Tester en local**
- `stripe listen --forward-to localhost:3000/payments/webhook` (Stripe CLI) fait arriver les webhooks sur le PC.
- Cartes de test : `4242 4242 4242 4242` (acceptée), `4000 0000 0000 0002` (refusée), date future, CVC au choix.

## Contrat `openapi.yaml`

Changement minimal et compatible avec le paiement simulé :
- `Payment.status` : ajout de `pending` (en attente du paiement sur la page Stripe) ;
- `Payment.checkoutUrl` : nouvelle propriété, l'adresse de la page Stripe Checkout.

À relire par **B** (propriétaire du contrat) et **A** dans la pull request.

## Côté mobile (rôle D) : déjà fait

- L'application n'ouvre `checkoutUrl` que si c'est **`https://checkout.stripe.com`** (ou le simulateur en
  développement) : une réponse modifiée ne peut pas envoyer le client vers une fausse page de paiement.
- Elle ne décide jamais que c'est payé : elle attend que le serveur dise `paid`.
- Le simulateur (`mobile/mock/simulateur.ts`) imite ce parcours avec une page de paiement de test locale.
