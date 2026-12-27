/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  // Pointe exclusivement sur tests/integration/ : la suite normale (tests/)
  // n'est jamais chargée par cette configuration.
  roots: ["<rootDir>/tests/integration"],
  // Setup des variables d'environnement nécessaires à config.ts (QR_SIGNING_KEY, etc.).
  // Réutilise les mêmes valeurs que la suite unitaire.
  setupFiles: ["<rootDir>/tests/setup.ts"],
  // globalSetup démarre le conteneur Docker avant le premier test ;
  // globalTeardown l'arrête et le supprime après le dernier.
  globalSetup: "<rootDir>/tests/integration/setup.ts",
  globalTeardown: "<rootDir>/tests/integration/teardown.ts",
  // Délai généreux : le démarrage du conteneur + pg_isready peut prendre ~10 s.
  testTimeout: 30000,
  // Un seul worker : les tests d'intégration partagent la même base et doivent
  // s'exécuter séquentiellement pour éviter les interférences sur les données.
  maxWorkers: 1,
};
