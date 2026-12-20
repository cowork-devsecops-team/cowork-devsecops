/**
 * globalTeardown Jest — tests d'intégration PgScanStore.
 *
 * Arrête et supprime uniquement le conteneur cowork-test-pg.
 * Les autres conteneurs (hyperswitch-pg-1, etc.) ne sont pas touchés.
 */

import { spawnSync } from "child_process";
import * as fs from "fs";
import { ENV_FILE } from "./setup";

const CONTAINER_NAME = "cowork-test-pg";

export default async function globalTeardown(): Promise<void> {
  spawnSync(`docker stop ${CONTAINER_NAME}`, { shell: true });
  spawnSync(`docker rm ${CONTAINER_NAME}`, { shell: true });

  // Suppression du fichier d'URL temporaire s'il existe encore.
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin statique construit avec __dirname, sans entrée utilisateur.
    fs.unlinkSync(ENV_FILE);
  } catch {
    // Fichier déjà absent (teardown précédent) : rien à faire.
  }

  console.log(`\n[integration] conteneur ${CONTAINER_NAME} arrêté et supprimé.`);
}
