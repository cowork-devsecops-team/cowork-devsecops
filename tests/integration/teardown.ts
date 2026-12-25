/**
 * globalTeardown Jest — supprime uniquement le conteneur de ce run.
 */

import { spawnSync } from "child_process";
import * as fs from "fs";
import { CONTAINER_FILE, ENV_FILE } from "./setup";

export default async function globalTeardown(): Promise<void> {
  let containerName: string;
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin statique construit avec __dirname.
    containerName = fs.readFileSync(CONTAINER_FILE, "utf8").trim();
  } catch (error) {
    if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "ENOENT") {
      throw error;
    }
    containerName = "";
  }

  if (containerName) {
    if (!/^cowork-test-pg-[a-z0-9-]+$/.test(containerName)) {
      throw new Error("Nom de conteneur de test invalide");
    }
    const result = spawnSync("docker", ["rm", "-f", "-v", containerName], { encoding: "utf8" });
    if (result.status !== 0) {
      throw new Error(`Suppression du conteneur de test impossible : ${result.stderr ?? ""}`);
    }
  }

  for (const file of [ENV_FILE, CONTAINER_FILE]) {
    try {
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemins temporaires statiques construits avec __dirname.
      fs.unlinkSync(file);
    } catch (error) {
      if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "ENOENT") {
        throw error;
      }
    }
  }

  console.log("\n[integration] conteneur PostgreSQL de test supprimé.");
}
