/**
 * Fabrique du Pool PostgreSQL applicatif.
 *
 * Isolée dans ce module pour être testée unitairement (options SSL, absence
 * de base) sans démarrer le serveur ni ouvrir de connexion réelle.
 * Le Pool reste créé une seule fois, dans server.ts, et injecté ensuite :
 * aucun repository ne construit sa propre connexion.
 */

import { Pool } from "pg";
import * as fs from "node:fs";
import { isValidPemCertificateBundle } from "./pem-ca";
import { logger } from "./logger";

/** Paramètres de configuration dont le Pool dépend. */
export interface PoolConfigInput {
  databaseUrl?: string;
  databaseSsl: boolean;
  databaseSslCaFile?: string;
}

/** Options passées au constructeur de Pool. */
export interface PoolOptions {
  connectionString: string;
  ssl?: { rejectUnauthorized: true; ca?: string };
}

/**
 * Lit et valide le PEM de CA privé, sans jamais en afficher le contenu.
 * Échec bloquant et explicite si le fichier est absent, illisible, ou si son
 * contenu n'est pas un bundle de certificats X.509 valides (chaque bloc est
 * réellement parsé) : le serveur ne démarre pas.
 */
function readCaPem(file: string): string {
  let content: string;
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin opérateur DATABASE_SSL_CA_FILE validé par config.ts ; lecture unique au démarrage, contenu jamais affiché.
    content = fs.readFileSync(file, "utf8");
  } catch {
    throw new Error(`DATABASE_SSL_CA_FILE introuvable ou illisible : ${file}`);
  }
  if (!isValidPemCertificateBundle(content)) {
    throw new Error(`DATABASE_SSL_CA_FILE n'est pas un PEM de certificat : ${file}`);
  }
  return content;
}

/**
 * Construit les options du Pool à partir de la configuration validée.
 * Retourne null quand aucune base n'est configurée : l'application utilise
 * alors ses repositories en mémoire (comportement local inchangé).
 *
 * TLS : ssl n'est fourni que si databaseSsl est vrai, avec vérification
 * stricte du certificat serveur (rejectUnauthorized: true). Jamais de
 * acceptUnauthorized:true : un certificat invalide doit couper la connexion.
 * Sans databaseSslCaFile, Node utilise ses CA publiques embarquées ; avec un
 * chemin fourni, le PEM est chargé et passé via ssl.ca (rejet inchangé).
 */
export function poolOptions(cfg: PoolConfigInput): PoolOptions | null {
  // Gardes dupliquant la validation config (fail-closed même en appel direct).
  if (cfg.databaseSslCaFile && !cfg.databaseUrl) {
    throw new Error("DATABASE_SSL_CA_FILE exige une DATABASE_URL");
  }
  if (cfg.databaseSslCaFile && !cfg.databaseSsl) {
    throw new Error("DATABASE_SSL_CA_FILE exige DATABASE_SSL=true");
  }
  if (!cfg.databaseUrl) return null;
  const ssl = cfg.databaseSsl
    ? {
        rejectUnauthorized: true as const,
        ...(cfg.databaseSslCaFile ? { ca: readCaPem(cfg.databaseSslCaFile) } : {}),
      }
    : undefined;
  return {
    connectionString: cfg.databaseUrl,
    ...(ssl ? { ssl } : {}),
  };
}

/**
 * Crée le Pool applicatif, ou undefined quand aucune base n'est configurée.
 * server.ts est l'unique appelant : la connexion est possédée par le serveur.
 */
export function createPool(cfg: PoolConfigInput): Pool | undefined {
  const options = poolOptions(cfg);
  if (!options) return undefined;
  const pool = new Pool(options);
  // Un client inactif peut échouer (coupure réseau, redémarrage de la base).
  // Sans écouteur, l'erreur émise par le Pool peut arrêter le processus.
  pool.on("error", (err: Error) => {
    logger.error({ message: err.message }, "pg_pool_idle_client_error");
  });
  return pool;
}
