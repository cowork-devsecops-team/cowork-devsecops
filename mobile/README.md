# Application mobile CoWork (React Native, Expo)

Responsable : rôle D. L'application fait **tout le parcours du client**, comme le site web :

1. **Créer un compte** ou **se connecter**
2. **Choisir un espace** (poste de travail ou salle de réunion)
3. **Choisir le jour et le créneau** (créneaux d'une heure entre 09:00 et 17:00 UTC, comme le contrat de B)
4. **Réserver** : la réservation est créée « en attente de paiement », au prix calculé par le serveur
5. **Payer avec Stripe** (mode test) : l'application ouvre la page Stripe Checkout, le client y tape
   la carte de test, puis l'application attend que le serveur confirme (webhook de Stripe)
6. **Afficher le QR code** d'accès, à montrer à l'entrée

Elle suit le contrat `openapi.yaml` (racine du dépôt). En attendant les vraies routes de A et B,
elle tourne sur un **simulateur** (`mock/simulateur.ts`) qui applique les mêmes règles que le contrat.

## Lancer l'application (Git Bash)

**1. Installer** (une seule fois, Node 22.18+, 24 ou 26) :

```bash
cd ~/cowork-devsecops/mobile
npm ci --prefer-offline
```

**2. Donner l'adresse de l'API.** Dans PowerShell, `ipconfig` : prends l'**Adresse IPv4** de la carte
Wi-Fi (celle qui a une passerelle). Puis `cp .env.example .env` et mets par exemple :
`EXPO_PUBLIC_API_URL=http://192.168.0.11:4010`. Émulateur Android : `http://10.0.2.2:4010`.

**3. Terminal 1 : le simulateur**

```bash
cd ~/cowork-devsecops/mobile
npm run mock
```

Les données sont **en mémoire** : à chaque redémarrage du simulateur, les comptes et les réservations
disparaissent. Il faut alors recréer un compte dans l'application (« Créer un compte »).

Au moment de payer, le simulateur ouvre **sa propre page de paiement de test** (bandeau « Simulateur de
paiement CoWork ») à la place de Stripe : deux boutons, « paiement accepté » ou « carte refusée ».
Avec le vrai serveur, ce sera la page de Stripe et la carte de test `4242 4242 4242 4242`.
`MODE_PAIEMENT=simule npm run mock` : paiement accepté tout de suite, sans page.

**4. Terminal 2 : l'application** (en forçant la bonne adresse si le PC a des cartes virtuelles)

```bash
cd ~/cowork-devsecops/mobile
REACT_NATIVE_PACKAGER_HOSTNAME=192.168.0.11 npx expo start
```

PowerShell : `$env:REACT_NATIVE_PACKAGER_HOSTNAME="192.168.0.11"` puis `npx expo start`.

**5. Sur le téléphone :** Expo Go, **même Wi-Fi** que le PC.
- Android : scanner le QR code depuis Expo Go.
- iPhone : scanner avec l'appareil photo, autoriser « Réseau local », et être connecté au **même
  compte Expo** dans Expo Go et dans le terminal (`npx expo login`).
- Si le téléphone ne trouve pas le PC : réseau Wi-Fi Windows en profil **Privé**.

## Vérifier le contrat avec Prism

`npm run mock:prism` lance Prism à la place du simulateur : il répond avec des données **au hasard**
(dates en 1950, prix négatifs…), donc le parcours ne se fait pas bien à l'écran, mais il **refuse
toute requête qui ne respecte pas `openapi.yaml`**. Les appels de l'application y ont été testés :
paiement sans `Idempotency-Key` → 422, réservation avec un champ prix → 400, sans jeton → 401.

## Tests

```bash
cd ~/cowork-devsecops/mobile && npm run typecheck          # TypeScript de l'application
cd ~/cowork-devsecops && npx jest tests/mobile-logique.test.ts tests/mobile-simulateur.test.ts
```

- `mobile-logique` : règles de l'application (HTTPS, mot de passe, jours, créneaux, QR, erreurs).
- `mobile-simulateur` : règles de sécurité du simulateur (voir plus bas), qui sont aussi celles que
  le vrai backend doit respecter.

## Choix de sécurité (OWASP MASVS)

| MASVS | Choix | Pourquoi |
|---|---|---|
| STORAGE | Jetons dans **expo-secure-store** (Keychain iOS / Keystore Android), lisibles seulement téléphone déverrouillé, jamais copiés sur un autre appareil | AsyncStorage est un simple fichier, lisible sur un téléphone rooté |
| STORAGE | Mots de passe jamais enregistrés, effacés de la mémoire après connexion ou inscription ; `allowBackup: false` | rien à voler sur le téléphone ni dans les sauvegardes |
| NETWORK | **HTTPS obligatoire** hors développement (l'application refuse de démarrer sinon) | mot de passe et jetons ne circulent jamais en clair |
| AUTH | Jeton d'accès court + renouvellement à usage unique, un seul essai puis déconnexion ; mot de passe de 12 caractères minimum (même règle que l'API) | une session volée ne dure pas |
| AUTH | **Aucun prix envoyé** à la création de la réservation : le serveur le calcule | un client modifié ne peut pas choisir son prix |
| AUTH | **Clé d'idempotence** tirée au hasard (`expo-crypto`, générateur cryptographique) et **réutilisée** si le réseau coupe | pas de double débit en cas de nouvel essai |
| AUTH | La réservation ne devient « payée » que sur confirmation **du serveur** (webhook signé de Stripe) ; l'application ne décide jamais | impossible d'obtenir un QR sans payer |
| NETWORK | La page de paiement n'est ouverte que si c'est **`https://checkout.stripe.com`** (ou le simulateur en développement) | une réponse modifiée ne peut pas envoyer vers une fausse page de paiement |
| PLATFORM | **Capture d'écran bloquée** sur l'écran du QR | le QR d'accès ne doit pas être partagé |
| CODE | Aucun secret dans l'application (`EXPO_PUBLIC_API_URL` est une adresse publique), aucune clé Stripe, aucune carte bancaire saisie dans l'application (elle est tapée sur la page de Stripe) | tout ce qui est dans l'APK peut être lu (jadx, MobSF) |
| CODE | Pas de bibliothèque de navigation, messages d'erreur simples, délai de 15 s par requête | moins de dépendances, pas de fuite d'informations |
| CODE | Version release signée avec **notre clé** (plugin `plugins/signature-release.js`), jamais avec la clé de debug | personne ne peut publier une fausse mise à jour (MobSF) |
| PLATFORM | **Android 10 minimum** (`minSdkVersion: 29`) | pas d'installation sur des téléphones sans correctifs de sécurité (MobSF) |
| PLATFORM | **7 permissions inutiles bloquées** (`android.blockedPermissions` : stockage, photos, empreinte, vibreur, fenêtre par-dessus les autres) | moindre privilège : l'application ne demande qu'Internet (MobSF) |

**Dépendances (SCA) :** `npm audit` signale 7 vulnérabilités **modérées** dans `minimatch`, via
`@expo/fingerprint`, un **outil de build** d'Expo qui n'est pas embarqué dans l'application. La
correction proposée rétrograderait Expo : risque accepté, à revérifier à chaque mise à jour d'Expo.

## Analyse MobSF de l'APK

Résultat avant/après (score 43 → 52, alertes graves 4 → 1) : **`evidence/mobile/mobsf-avant-apres.md`**.

**Construire l'APK release** (il faut Java 17 ou plus et le SDK Android ; sinon : EAS Build d'Expo) :

```bash
cd mobile
npx expo prebuild --platform android --clean
# Adresse publique de l'API (jamais de secret dans EXPO_PUBLIC_*) :
export EXPO_PUBLIC_API_URL=https://<adresse-de-l-api>
# Clé de signature : créée UNE fois par l'équipe, gardée hors du dépôt (*.jks est ignoré).
keytool -genkeypair -keystore ~/cowork-release.jks -storetype PKCS12 -alias cowork \
  -keyalg RSA -keysize 4096 -sigalg SHA256withRSA -validity 10000
export COWORK_KEYSTORE=~/cowork-release.jks COWORK_KEY_ALIAS=cowork
read -s -p "Mot de passe de la clé : " COWORK_KEYSTORE_PASSWORD; export COWORK_KEYSTORE_PASSWORD
export COWORK_KEY_PASSWORD="$COWORK_KEYSTORE_PASSWORD"
cd android && ./gradlew assembleRelease
# APK : android/app/build/outputs/apk/release/app-release.apk
```

**Analyser :** `docker run -d --name mobsf -p 8000:8000 opensecurity/mobile-security-framework-mobsf:latest`,
puis http://localhost:8000 (identifiant `mobsf` / `mobsf`), **Upload & Analyze**, puis **PDF Report**.
Les APK ne vont jamais dans le dépôt (`*.apk` est ignoré).

## À reprendre dans le vrai backend (A et B)

Voir **`docs/paiement-stripe.md`** : ce que le serveur doit faire avec Stripe Checkout, et le petit
changement du contrat (`Payment.status: pending` et `Payment.checkoutUrl`).

Le simulateur a révélé un cas à ne pas oublier : **un 2e paiement avec une autre clé d'idempotence**
avant la confirmation. Il faut renvoyer la même session Stripe (une seule par réservation) et refuser
(409) une fois payée, sinon le client est débité deux fois. Test : `tests/mobile-simulateur.test.ts`.

## Suite

- Brancher la vraie API quand elle sera prête (`EXPO_PUBLIC_API_URL` vers le backend).
- Écran gestionnaire : scanner le QR à l'entrée (`POST /qr/verify`, rôle gestionnaire).
