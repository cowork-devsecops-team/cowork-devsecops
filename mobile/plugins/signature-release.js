// Plugin Expo (role D, correction MobSF) : l'APK « release » n'est plus signe avec la cle de debug.
//
// Par defaut, le projet Android genere par Expo signe la version release avec debug.keystore,
// une cle publique connue de tous : n'importe qui pourrait publier une fausse mise a jour.
// Ici, la version release est signee avec NOTRE cle, lue dans des variables d'environnement.
// La cle (.jks) et ses mots de passe ne sont JAMAIS dans le depot (*.jks est dans .gitignore).
// Sans ces variables, l'APK release n'est pas signe du tout (jamais avec la cle de debug).
// Signatures v2 et v3 (la v3 permet de changer de cle plus tard sans casser les mises a jour).
//
// Variables : COWORK_KEYSTORE (chemin absolu du .jks), COWORK_KEYSTORE_PASSWORD,
//             COWORK_KEY_ALIAS, COWORK_KEY_PASSWORD.

const { withAppBuildGradle } = require("expo/config-plugins");

const MARQUE = "// cowork: signature release";

const BLOC_SIGNATURE = `
        release { ${MARQUE}
            if (System.getenv("COWORK_KEYSTORE")) {
                storeFile file(System.getenv("COWORK_KEYSTORE"))
                storePassword System.getenv("COWORK_KEYSTORE_PASSWORD")
                keyAlias System.getenv("COWORK_KEY_ALIAS")
                keyPassword System.getenv("COWORK_KEY_PASSWORD")
            }
            enableV2Signing true
            enableV3Signing true
        }`;

function modifier(gradle) {
  if (gradle.includes(MARQUE)) return gradle;

  // 1. Dans buildTypes { release { ... } } : notre cle au lieu de la cle de debug.
  const release = /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/;
  if (!release.test(gradle)) throw new Error("signature-release : bloc buildTypes.release introuvable");
  gradle = gradle.replace(
    release,
    `$1signingConfig System.getenv("COWORK_KEYSTORE") ? signingConfigs.release : null`,
  );

  // 2. Dans signingConfigs { ... } : ajout de la configuration « release ».
  const configs = /signingConfigs\s*\{/;
  if (!configs.test(gradle)) throw new Error("signature-release : bloc signingConfigs introuvable");
  return gradle.replace(configs, (debut) => debut + BLOC_SIGNATURE);
}

module.exports = function signatureRelease(config) {
  return withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = modifier(cfg.modResults.contents);
    return cfg;
  });
};
module.exports.modifier = modifier;
