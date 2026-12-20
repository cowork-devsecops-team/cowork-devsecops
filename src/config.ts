import { z } from "zod";
import * as fs from "node:fs";
import { isValidPemCertificateBundle } from "./pem-ca";

/** Valeur d'exemple connue publiquement : refusée en production. */
export const EXAMPLE_QR_KEY = "change-me-change-me-change-me-change-me";

/**
 * Retourne true si la clé est acceptable dans l'environnement donné.
 * Exportée pour être testée directement sans passer par le cache de module.
 *
 * Règles :
 *  - En production, la valeur d'exemple publique est refusée.
 *  - En development ou test, cette règle ne s'applique pas.
 *  - La longueur minimale de 32 caractères est vérifiée séparément par .min().
 */
export function isQrKeyAllowed(key: string, nodeEnv: string): boolean {
  if (nodeEnv === "production" && key === EXAMPLE_QR_KEY) {
    return false;
  }
  return true;
}

/** Retourne true si l'URL est une URL PostgreSQL valide (postgres:// ou postgresql://). */
export function isValidPostgresUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      (parsed.protocol === "postgres:" || parsed.protocol === "postgresql:") &&
      parsed.hostname.length > 0
    );
  } catch {
    return false;
  }
}

/**
 * Clés de requête interdites dans DATABASE_URL : chacune peut activer TLS sans
 * vérification de certificat (sslmode=require/prefer), désactiver TLS
 * (sslmode=disable, ssl=false) ou fournir ses propres paramètres TLS.
 * TLS se pilote uniquement par DATABASE_SSL et DATABASE_SSL_CA_FILE.
 */
export const FORBIDDEN_DB_URL_QUERY_KEYS = [
  "sslmode",
  "ssl",
  "sslcert",
  "sslkey",
  "sslrootcert",
  "sslnegotiation",
] as const;

/** Retourne la première clé TLS interdite présente dans la query, sinon null. */
export function forbiddenTlsQueryParam(url: string): string | null {
  try {
    const parsed = new URL(url);
    for (const key of FORBIDDEN_DB_URL_QUERY_KEYS) {
      if (parsed.searchParams.has(key)) return key;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Vérifie que le chemin désigne un fichier lisible contenant un bundle PEM
 * valide : au moins un bloc CERTIFICATE complet, chaque bloc réellement
 * parsable en certificat X.509 (node:crypto). Ne retourne jamais le contenu ;
 * en cas d'échec, seul un message générique sans contenu de fichier est
 * produit par la validation Zod.
 */
export function isPemCertificateFile(path: string): boolean {
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin opérateur DATABASE_SSL_CA_FILE déjà validé (non vide) ; lu au démarrage, contenu jamais affiché.
    const content = fs.readFileSync(path, "utf8");
    return isValidPemCertificateBundle(content);
  } catch {
    return false;
  }
}

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),
    CORS_ORIGINS: z.string().default("http://localhost:5173"),
    QR_SIGNING_KEY: z
      .string()
      .min(32, "QR_SIGNING_KEY doit faire au moins 32 caracteres")
      .refine(
        (key) => isQrKeyAllowed(key, process.env.NODE_ENV ?? "development"),
        { message: "QR_SIGNING_KEY: la valeur d'exemple est interdite en production" },
      ),
    DATABASE_URL: z
      .string()
      .refine(isValidPostgresUrl, {
        message: "DATABASE_URL doit commencer par postgres:// ou postgresql://",
      })
      .refine((url) => forbiddenTlsQueryParam(url) === null, {
        message:
          "DATABASE_URL : parametre TLS interdit (sslmode/ssl/sslcert/sslkey/sslrootcert/sslnegotiation). " +
          "TLS se pilote uniquement via DATABASE_SSL et DATABASE_SSL_CA_FILE",
      })
      .optional(),
    // Nombre de proxys inverses de confiance devant l'API.
    // 0 en local (aucun proxy) ; 1 derrière un reverse proxy unique (nginx, Traefik).
    // Entier >= 0 uniquement : ni négatif, ni décimal, ni chaîne arbitraire.
    TRUST_PROXY: z
      .string()
      .regex(/^\d+$/, { message: "TRUST_PROXY doit etre un entier positif ou nul" })
      .default("0")
      .transform((v) => Number.parseInt(v, 10)),
    // TLS PostgreSQL : desactive par defaut en local (connexion non chiffree),
    // true uniquement quand DATABASE_URL est fournie (verifie par superRefine).
    DATABASE_SSL: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
    // Certificat CA privé (PEM) quand le serveur PostgreSQL n'est pas couvert
    // par les CA publiques Node.js. Optionnel ; vérifié lisible et PEM au
    // démarrage (fail-closed), contenu jamais affiché.
    DATABASE_SSL_CA_FILE: z
      .string()
      .refine(isPemCertificateFile, {
        message:
          "DATABASE_SSL_CA_FILE : fichier introuvable, illisible ou sans certificat PEM",
      })
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (val.NODE_ENV === "production" && !val.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "DATABASE_URL est requise en production",
        path: ["DATABASE_URL"],
      });
    }
    // TLS sans base : incohérence refusée tôt plutôt qu'ignorée silencieusement.
    if (val.DATABASE_SSL && !val.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "DATABASE_SSL=true exige une DATABASE_URL",
        path: ["DATABASE_SSL"],
      });
    }
    // CA privé sans URL : incohérence refusée au démarrage.
    if (val.DATABASE_SSL_CA_FILE && !val.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "DATABASE_SSL_CA_FILE exige une DATABASE_URL",
        path: ["DATABASE_SSL_CA_FILE"],
      });
    }
    // CA privé sans TLS actif : incohérence refusée au démarrage.
    if (val.DATABASE_SSL_CA_FILE && !val.DATABASE_SSL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "DATABASE_SSL_CA_FILE exige DATABASE_SSL=true",
        path: ["DATABASE_SSL_CA_FILE"],
      });
    }
  });

const env = schema.parse(process.env);

export const config = {
  nodeEnv: env.NODE_ENV,
  port: env.PORT,
  corsOrigins: env.CORS_ORIGINS.split(",").map((o) => o.trim()).filter((o) => o && o !== "*"),
  qrSigningKey: env.QR_SIGNING_KEY,
  databaseUrl: env.DATABASE_URL,
  // Nombre de hops proxy de confiance pour Express (app.set("trust proxy")).
  trustProxy: env.TRUST_PROXY,
  // TLS verifie pour le Pool PostgreSQL (rejectUnauthorized: true).
  databaseSsl: env.DATABASE_SSL,
  // Chemin du PEM de CA prive pour le TLS PostgreSQL (optionnel).
  databaseSslCaFile: env.DATABASE_SSL_CA_FILE,
};
