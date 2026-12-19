# MobSF : analyse de l'APK Android, avant et après correction

Responsable : rôle D. Outil : **MobSF v4** (Docker `opensecurity/mobile-security-framework-mobsf`),
analyse statique, le 19 décembre 2026. Application : CoWork 1.0.0 (`ma.fst.cowork`), version
**release** (celle qu'on publierait), construite depuis `mobile/` avec `expo prebuild` et Gradle
(`assembleRelease`, une seule architecture : `arm64-v8a`). Adresse d'API fictive en HTTPS
(`https://api.cowork.example`) : l'APK sert seulement à l'analyse.

| Fichier | Contenu |
|---|---|
| `01-mobsf-avant.pdf` | rapport complet, APK avant correction |
| `02-mobsf-apres.pdf` | rapport complet, APK après correction |
| `03-mobsf-avant-score.png`, `04-mobsf-apres-score.png` | captures du score dans MobSF |

Empreintes SHA-256 des APK analysés (les APK ne sont pas dans le dépôt) :

- avant : `e3aee11e9088287e0ab6d7d03bb42df48c6a76e2dd20d2a2c928aae494fbb99e`
- après : `313e385da76b8063cbec5323722b457582bed1956e2b1e627c66ce87cc4a8fdc`

## Résultat

| | Avant | Après |
|---|---|---|
| Score de sécurité MobSF | 43 / 100 | **52 / 100** |
| Alertes graves (High) | 4 | **1** (fausse alerte, voir plus bas) |
| Avertissements (Warning) | 14 | 14 |
| Hotspot | 1 | 0 |
| Permissions demandées | 10, dont 4 « dangereuses » | **3, dont 0 dangereuse** |
| Permissions souvent utilisées par les logiciels malveillants | 5 / 25 | 1 / 25 (Internet) |
| Certificat de signature | clé de **debug** Android, SHA-1 | **clé CoWork**, RSA 4096, SHA-256 |
| Android minimum | 7.0 (API 24) | **10 (API 29)** |

Le score MobSF dépend de la proportion d'alertes graves, d'avertissements et de bonnes pratiques.
Il reste « moyen » parce que la plupart des avertissements viennent des **bibliothèques** (React
Native, Expo, Fresco de Facebook, OkHttp), pas de notre code.

## Alertes graves : décision pour chacune

| Alerte MobSF | Cause | Décision |
|---|---|---|
| Application signée avec un **certificat de debug** | Le projet Android d'Expo signe la version release avec `debug.keystore`, une clé connue de tous : n'importe qui pourrait publier une fausse mise à jour. | **Corrigé** : plugin `mobile/plugins/signature-release.js`. La release est signée avec notre clé, lue dans des variables d'environnement. Sans clé, l'APK n'est pas signé, et jamais avec la clé de debug. |
| Certificat en **SHA-1** (collisions possibles) | Même clé de debug, créée en 2013. | **Corrigé** : nouvelle clé RSA 4096, signature SHA-256, schéma de signature v3. |
| **Android 7** accepté (minSdk 24) | Valeur par défaut d'Expo. Ces téléphones ne reçoivent plus de correctifs de sécurité. | **Corrigé** : `minSdkVersion: 29` (Android 10) avec `expo-build-properties`. Prix : les téléphones sous Android 7 à 9 ne peuvent plus installer l'application. |
| Chiffrement **AES-CBC avec PKCS7** (attaque « padding oracle ») | Ce n'est pas notre code. La chaîne `AES/CBC/PKCS7Padding` vient de `androidx.biometric` (Google), utilisée par `expo-secure-store` pour l'authentification par empreinte. Elle crée un faux objet de chiffrement et ne chiffre aucune donnée. R8 l'a fusionnée dans la classe `expo.modules.securestore.AuthenticationHelper` (vérifié avec le fichier `mapping.txt` du build). Nos jetons sont chiffrés par SecureStore en **AES-GCM** avec une clé du Keystore Android (`AESEncryptor.kt`), et l'application n'utilise pas l'empreinte. | **Faux positif**, gardé visible dans le rapport (pas de suppression dans MobSF). Impossible à retirer sans modifier `expo-secure-store`. |

## Permissions retirées

Ajoutées par Expo et ses modules, inutiles pour CoWork, bloquées par `android.blockedPermissions`
dans `mobile/app.json` (principe du moindre privilège) :

`READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`, `SYSTEM_ALERT_WINDOW`
(fenêtre par-dessus les autres applications), `VIBRATE`, `USE_BIOMETRIC`, `USE_FINGERPRINT`.

Restent : `INTERNET` (appels à l'API), `DETECT_SCREEN_CAPTURE` (permission « normale », ajoutée par
`expo-screen-capture`, le module qui bloque les captures sur l'écran du QR) et une permission interne d'AndroidX pour un
récepteur non exporté.

## Avertissements restants (risque accepté ou faux positif)

| Avertissement | Origine | Pourquoi on le garde |
|---|---|---|
| `taskAffinity` sur `BrowserProxyActivity` | `expo-web-browser` (page de paiement Stripe) | Activité non exportée, réglage voulu par Expo pour revenir dans l'application après le paiement. |
| Récepteur `ProfileInstallReceiver` exporté | AndroidX | Protégé par la permission `DUMP`, réservée au système. |
| MD5, SHA-1, générateur aléatoire non sûr, fichiers temporaires, adresse IP, WebView, accès au stockage externe | Code des bibliothèques (Fresco, Kotlin, OkHttp, Expo) | Pas d'usage pour la sécurité dans notre application. Le stockage externe n'est plus accessible : les permissions sont retirées. Nos clés d'idempotence viennent de `expo-crypto` (générateur cryptographique). |
| `eval` et URL `http://` dans le JavaScript | Bibliothèques React Native (adresses de documentation, espace de noms SVG, serveur de développement) | Aucun appel réseau en HTTP : l'application refuse de démarrer si l'API n'est pas en HTTPS (`mobile/src/logique.ts`). |
| « Possible secrets » | Tables hexadécimales et noms de fonctions des bibliothèques | Aucun secret de CoWork : vérifié, et l'application n'en contient aucun par conception. |
| APKiD : « DexGuard », « Anti-VM » | Détection automatique d'APKiD | Pas de DexGuard dans le build : seulement R8, l'outil standard d'Android. Les tests « Anti-VM » sont dans les bibliothèques. |

## Lien avec l'OWASP Mobile Top 10 (2024)

| Risque | Ce que MobSF a montré | Mesure |
|---|---|---|
| M8 Mauvaise configuration de sécurité | clé de debug, permissions inutiles, vieux Android accepté | corrigé |
| M10 Cryptographie insuffisante | certificat SHA-1 ; AES-CBC (faux positif) | corrigé / expliqué |
| M9 Stockage de données non sécurisé | rien dans notre code ; `allowBackup: false` déjà en place | déjà protégé |
| M5 Communication non sécurisée | aucune URL `http://` utilisée par l'application | déjà protégé (HTTPS obligatoire) |
| M1 Mauvais usage des identifiants | aucun secret dans l'APK | déjà protégé |
| M2 Chaîne d'approvisionnement | la plupart des avertissements viennent des bibliothèques | risque suivi : `npm audit` et nouveau scan MobSF à chaque mise à jour d'Expo |
| M7 Protection du binaire | code Java/Kotlin réduit et renommé par R8 (`minifyEnabled`) | déjà en place (pas d'anti-débogage : hors périmètre) |

## Limites

- Analyse **statique** seulement. L'analyse dynamique de MobSF demande un émulateur Android rooté.
- L'APK « après » est signé avec une **clé de démonstration**, créée pour ce test et gardée hors du
  dépôt. Pour une vraie publication, l'équipe crée sa propre clé (voir `mobile/README.md`).
- Les avertissements des bibliothèques sont à revérifier à chaque mise à jour d'Expo.
