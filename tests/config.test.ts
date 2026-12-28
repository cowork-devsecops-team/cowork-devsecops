import { isQrKeyAllowed, isValidPostgresUrl, forbiddenTlsQueryParam, EXAMPLE_QR_KEY } from "../src/config";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as tls from "node:tls";

const VALID_KEY = "une-cle-suffisamment-longue-pour-la-prod-00";
const VALID_METRICS_TOKEN = "m".repeat(32); // factice, tests uniquement
const SHORT_KEY = "trop-courte";
const VALID_DB_URL = "postgresql://cowork_app:secret@localhost:5432/cowork";
const BASE_ENV = { NODE_ENV: "development", QR_SIGNING_KEY: VALID_KEY };

describe("isQrKeyAllowed — garde de la clé QR", () => {
  it("refuse la clé d'exemple en production", () => {
    expect(isQrKeyAllowed(EXAMPLE_QR_KEY, "production")).toBe(false);
  });

  it("accepte la clé d'exemple en development", () => {
    expect(isQrKeyAllowed(EXAMPLE_QR_KEY, "development")).toBe(true);
  });

  it("accepte la clé d'exemple en test", () => {
    expect(isQrKeyAllowed(EXAMPLE_QR_KEY, "test")).toBe(true);
  });

  it("accepte une clé valide en production", () => {
    expect(isQrKeyAllowed(VALID_KEY, "production")).toBe(true);
  });
});

/**
 * Tests d'intégration : charge une copie fraîche de src/config.ts via
 * jest.isolateModules() pour déclencher réellement schema.parse(process.env).
 * Chaque test sauvegarde et restaure process.env dans un bloc try/finally,
 * garantissant la restauration même en cas d'échec.
 */
describe("schéma Zod de QR_SIGNING_KEY (validation réelle)", () => {
  function loadConfig(env: Record<string, string>): void {
    const saved = { ...process.env };
    Object.assign(process.env, env);
    jest.resetModules();
    try {
      // require() est nécessaire ici : jest.isolateModules exige un import synchrone.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      jest.isolateModules(() => { require("../src/config"); });
    } finally {
      // Restaure exactement les clés modifiées, supprime celles ajoutées.
      for (const key of Object.keys(env)) {
        if (key in saved) {
          // eslint-disable-next-line security/detect-object-injection
          process.env[key] = saved[key];
        } else {
          // eslint-disable-next-line security/detect-object-injection
          delete process.env[key];
        }
      }
      jest.resetModules();
    }
  }

  it("refuse une clé de moins de 32 caractères", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "development", QR_SIGNING_KEY: SHORT_KEY }),
    ).toThrow();
  });

  it("refuse la clé d'exemple en production", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "production", METRICS_TOKEN: VALID_METRICS_TOKEN, QR_SIGNING_KEY: EXAMPLE_QR_KEY }),
    ).toThrow();
  });

  it("refuse la production sans METRICS_TOKEN", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "production", QR_SIGNING_KEY: VALID_KEY, DATABASE_URL: VALID_DB_URL }),
    ).toThrow();
  });
  it("accepte une clé valide en production avec DATABASE_URL", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "production", METRICS_TOKEN: VALID_METRICS_TOKEN, QR_SIGNING_KEY: VALID_KEY, DATABASE_URL: VALID_DB_URL }),
    ).not.toThrow();
  });

  it("accepte la clé d'exemple en development", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "development", QR_SIGNING_KEY: EXAMPLE_QR_KEY }),
    ).not.toThrow();
  });

  it("accepte la clé d'exemple en test", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "test", QR_SIGNING_KEY: EXAMPLE_QR_KEY }),
    ).not.toThrow();
  });

  // [TEST : CORS explicite] Une origine wildcard ne peut jamais activer CORS avec credentials.
  it("refuse CORS_ORIGINS=* au démarrage", () => {
    expect(() =>
      loadConfig({
        NODE_ENV: "development",
        QR_SIGNING_KEY: EXAMPLE_QR_KEY,
        CORS_ORIGINS: "*",
      }),
    ).toThrow();
  });
});

describe("DATABASE_URL — validation et fail-closed production", () => {
  function loadConfig(env: Record<string, string>): void {
    const saved = { ...process.env };
    Object.assign(process.env, env);
    jest.resetModules();
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      jest.isolateModules(() => { require("../src/config"); });
    } finally {
      for (const key of Object.keys(env)) {
        if (key in saved) {
          // eslint-disable-next-line security/detect-object-injection
          process.env[key] = saved[key];
        } else {
          // eslint-disable-next-line security/detect-object-injection
          delete process.env[key];
        }
      }
      jest.resetModules();
    }
  }

  it("isValidPostgresUrl accepte postgres://", () => {
    expect(isValidPostgresUrl("postgres://user:pw@host:5432/db")).toBe(true);
  });

  it("isValidPostgresUrl accepte postgresql://", () => {
    expect(isValidPostgresUrl("postgresql://user:pw@host:5432/db")).toBe(true);
  });

  it("isValidPostgresUrl refuse mysql://", () => {
    expect(isValidPostgresUrl("mysql://user:pw@host/db")).toBe(false);
  });

  it("isValidPostgresUrl refuse une URL sans protocole", () => {
    expect(isValidPostgresUrl("localhost:5432/db")).toBe(false);
  });

  it("isValidPostgresUrl refuse postgres:// seul (sans hostname)", () => {
    expect(isValidPostgresUrl("postgres://")).toBe(false);
  });

  it("isValidPostgresUrl refuse une URL postgres mal formée (hostname vide)", () => {
    expect(isValidPostgresUrl("postgres:///dbname")).toBe(false);
  });

  it("refuse en production si DATABASE_URL est absente", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "production", METRICS_TOKEN: VALID_METRICS_TOKEN, QR_SIGNING_KEY: VALID_KEY }),
    ).toThrow();
  });

  it("refuse en production si DATABASE_URL n'est pas une URL postgres valide", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "production", METRICS_TOKEN: VALID_METRICS_TOKEN, QR_SIGNING_KEY: VALID_KEY, DATABASE_URL: "mysql://host/db" }),
    ).toThrow();
  });

  it("accepte en production avec une DATABASE_URL postgres:// valide", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "production", METRICS_TOKEN: VALID_METRICS_TOKEN, QR_SIGNING_KEY: VALID_KEY, DATABASE_URL: "postgres://user:pw@host:5432/db" }),
    ).not.toThrow();
  });

  it("accepte en production avec une DATABASE_URL postgresql:// valide", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "production", METRICS_TOKEN: VALID_METRICS_TOKEN, QR_SIGNING_KEY: VALID_KEY, DATABASE_URL: VALID_DB_URL }),
    ).not.toThrow();
  });

  it("accepte en development sans DATABASE_URL", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "development", QR_SIGNING_KEY: VALID_KEY }),
    ).not.toThrow();
  });

  it("accepte en development avec une DATABASE_URL valide", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "development", QR_SIGNING_KEY: VALID_KEY, DATABASE_URL: VALID_DB_URL }),
    ).not.toThrow();
  });

  // [TEST : paiement fail-closed] Le mode Hyperswitch ne doit jamais sélectionner le dépôt mémoire.
  it("refuse PAYMENTS_MODE=hyperswitch sans DATABASE_URL", () => {
    const savedDatabaseUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      expect(() => loadConfig({
        NODE_ENV: "development",
        QR_SIGNING_KEY: EXAMPLE_QR_KEY,
        JWT_SECRET: VALID_KEY,
        PAYMENTS_MODE: "hyperswitch",
        HYPERSWITCH_BASE_URL: "http://localhost:8080",
        HYPERSWITCH_PUBLIC_API_URL: "http://localhost:8080",
        HYPERSWITCH_WEB_URL: "http://localhost:9050",
        HYPERSWITCH_API_KEY: "test-api-key-only",
        HYPERSWITCH_PUBLISHABLE_KEY: "pk_snd_test-only",
        HYPERSWITCH_PROFILE_ID: "pro_test_only",
        HYPERSWITCH_WEBHOOK_SECRET: "w".repeat(34),
        PAYMENTS_RETURN_URL: "http://localhost:5173/payment-result",
      })).toThrow(/DATABASE_URL/);
    } finally {
      if (savedDatabaseUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = savedDatabaseUrl;
    }
  });

  it("refuse en development une DATABASE_URL invalide", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "development", QR_SIGNING_KEY: VALID_KEY, DATABASE_URL: "not-a-url" }),
    ).toThrow();
  });

  it("accepte en test sans DATABASE_URL", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "test", QR_SIGNING_KEY: EXAMPLE_QR_KEY }),
    ).not.toThrow();
  });
});

describe("TRUST_PROXY — validation du nombre de proxys de confiance", () => {
  function loadConfig(env: Record<string, string>): void {
    const saved = { ...process.env };
    Object.assign(process.env, env);
    jest.resetModules();
    try {
      // require() synchrone nécessaire pour jest.isolateModules.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      jest.isolateModules(() => { require("../src/config"); });
    } finally {
      for (const key of Object.keys(env)) {
        if (key in saved) {
          // eslint-disable-next-line security/detect-object-injection
          process.env[key] = saved[key];
        } else {
          // eslint-disable-next-line security/detect-object-injection
          delete process.env[key];
        }
      }
      jest.resetModules();
    }
  }

  it("accepte 0 (défaut local : aucun proxy de confiance)", () => {
    expect(() => loadConfig({ ...BASE_ENV, TRUST_PROXY: "0" })).not.toThrow();
  });

  it("accepte un entier positif (1 derrière un reverse proxy unique)", () => {
    expect(() => loadConfig({ ...BASE_ENV, TRUST_PROXY: "1" })).not.toThrow();
  });

  it("accepte un entier plus grand (chaîne de proxys)", () => {
    expect(() => loadConfig({ ...BASE_ENV, TRUST_PROXY: "3" })).not.toThrow();
  });

  it("refuse un entier négatif", () => {
    expect(() => loadConfig({ ...BASE_ENV, TRUST_PROXY: "-1" })).toThrow();
  });

  it("refuse un décimal", () => {
    expect(() => loadConfig({ ...BASE_ENV, TRUST_PROXY: "1.5" })).toThrow();
  });

  it("refuse une valeur non numérique", () => {
    expect(() => loadConfig({ ...BASE_ENV, TRUST_PROXY: "true" })).toThrow();
  });

  it("refuse une valeur vide", () => {
    expect(() => loadConfig({ ...BASE_ENV, TRUST_PROXY: "" })).toThrow();
  });
});

describe("DATABASE_SSL — validation du TLS PostgreSQL", () => {
  function loadConfig(env: Record<string, string>): void {
    const saved = { ...process.env };
    Object.assign(process.env, env);
    jest.resetModules();
    try {
      // require() synchrone nécessaire pour jest.isolateModules.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      jest.isolateModules(() => { require("../src/config"); });
    } finally {
      for (const key of Object.keys(env)) {
        if (key in saved) {
          // eslint-disable-next-line security/detect-object-injection
          process.env[key] = saved[key];
        } else {
          // eslint-disable-next-line security/detect-object-injection
          delete process.env[key];
        }
      }
      jest.resetModules();
    }
  }

  it("refuse DATABASE_SSL=true sans DATABASE_URL", () => {
    expect(() => loadConfig({ ...BASE_ENV, DATABASE_SSL: "true" })).toThrow();
  });

  it("accepte DATABASE_SSL=true avec une DATABASE_URL valide", () => {
    expect(() =>
      loadConfig({ ...BASE_ENV, DATABASE_URL: VALID_DB_URL, DATABASE_SSL: "true" }),
    ).not.toThrow();
  });

  it("accepte DATABASE_SSL=false sans DATABASE_URL (défaut local)", () => {
    expect(() => loadConfig({ ...BASE_ENV, DATABASE_SSL: "false" })).not.toThrow();
  });

  it("refuse une valeur hors true/false (fail-closed, pas de truthy implicite)", () => {
    expect(() => loadConfig({ ...BASE_ENV, DATABASE_SSL: "yes" })).toThrow();
    expect(() => loadConfig({ ...BASE_ENV, DATABASE_SSL: "1" })).toThrow();
  });
});

// Fixtures PEM pour DATABASE_SSL_CA_FILE : fichiers temporaires contrôlés par
// le test. Le bundle valide provient des certificats racines publics connus
// de Node (tls.rootCertificates) : réels et parsables, mais publics, donc
// jamais un secret ; le faux PEM porte les marqueurs avec un corps invalide.
const CA_VALID_FILE = path.join(os.tmpdir(), `cowork-ca-valid-${process.pid}.pem`);
const CA_INVALID_FILE = path.join(os.tmpdir(), `cowork-ca-invalid-${process.pid}.txt`);
const CA_EMPTY_FILE = path.join(os.tmpdir(), `cowork-ca-empty-${process.pid}.pem`);
const CA_MALFORMED_FILE = path.join(os.tmpdir(), `cowork-ca-malformed-${process.pid}.pem`);
const VALID_BUNDLE_PEM = tls.rootCertificates.slice(0, 2).join("\n");
const MALFORMED_PEM = "-----BEGIN CERTIFICATE-----\nceci-n-est-pas-un-certificat-valide\n-----END CERTIFICATE-----\n";

beforeAll(() => {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin de fixture temporaire construit par le test.
  fs.writeFileSync(CA_VALID_FILE, VALID_BUNDLE_PEM, "utf8");
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin de fixture temporaire construit par le test.
  fs.writeFileSync(CA_INVALID_FILE, "ceci-n-est-pas-un-certificat", "utf8");
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin de fixture temporaire construit par le test.
  fs.writeFileSync(CA_EMPTY_FILE, "", "utf8");
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin de fixture temporaire construit par le test.
  fs.writeFileSync(CA_MALFORMED_FILE, MALFORMED_PEM, "utf8");
});

afterAll(() => {
  fs.rmSync(CA_VALID_FILE, { force: true });
  fs.rmSync(CA_INVALID_FILE, { force: true });
  fs.rmSync(CA_EMPTY_FILE, { force: true });
  fs.rmSync(CA_MALFORMED_FILE, { force: true });
});

describe("DATABASE_URL — paramètres TLS interdits dans l'URL", () => {
  function loadConfig(env: Record<string, string>): void {
    const saved = { ...process.env };
    Object.assign(process.env, env);
    jest.resetModules();
    try {
      // require() synchrone nécessaire pour jest.isolateModules.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      jest.isolateModules(() => { require("../src/config"); });
    } finally {
      for (const key of Object.keys(env)) {
        if (key in saved) {
          // eslint-disable-next-line security/detect-object-injection
          process.env[key] = saved[key];
        } else {
          // eslint-disable-next-line security/detect-object-injection
          delete process.env[key];
        }
      }
      jest.resetModules();
    }
  }

  it("forbiddenTlsQueryParam identifie sslmode", () => {
    expect(forbiddenTlsQueryParam(`${VALID_DB_URL}?sslmode=require`)).toBe("sslmode");
  });

  it("forbiddenTlsQueryParam identifie ssl", () => {
    expect(forbiddenTlsQueryParam(`${VALID_DB_URL}?ssl=true`)).toBe("ssl");
  });

  it("forbiddenTlsQueryParam retourne null sans paramètre TLS", () => {
    expect(forbiddenTlsQueryParam(VALID_DB_URL)).toBeNull();
  });

  it("refuse sslmode=require (TLS sans vérification de certificat)", () => {
    expect(() =>
      loadConfig({ ...BASE_ENV, DATABASE_URL: `${VALID_DB_URL}?sslmode=require` }),
    ).toThrow();
  });

  it("refuse sslmode=verify-full : aucun paramètre TLS n'est toléré, même vérifié", () => {
    expect(() =>
      loadConfig({ ...BASE_ENV, DATABASE_URL: `${VALID_DB_URL}?sslmode=verify-full` }),
    ).toThrow();
  });

  it("refuse ssl=true", () => {
    expect(() =>
      loadConfig({ ...BASE_ENV, DATABASE_URL: `${VALID_DB_URL}?ssl=true` }),
    ).toThrow();
  });

  it("refuse sslrootcert", () => {
    expect(() =>
      loadConfig({ ...BASE_ENV, DATABASE_URL: `${VALID_DB_URL}?sslrootcert=/tmp/ca.pem` }),
    ).toThrow();
  });

  it("accepte une URL sans aucun paramètre de requête", () => {
    expect(() => loadConfig({ ...BASE_ENV, DATABASE_URL: VALID_DB_URL })).not.toThrow();
  });
});

describe("DATABASE_SSL_CA_FILE — CA privé pour le TLS PostgreSQL", () => {
  function loadConfig(env: Record<string, string>): void {
    const saved = { ...process.env };
    Object.assign(process.env, env);
    jest.resetModules();
    try {
      // require() synchrone nécessaire pour jest.isolateModules.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      jest.isolateModules(() => { require("../src/config"); });
    } finally {
      for (const key of Object.keys(env)) {
        if (key in saved) {
          // eslint-disable-next-line security/detect-object-injection
          process.env[key] = saved[key];
        } else {
          // eslint-disable-next-line security/detect-object-injection
          delete process.env[key];
        }
      }
      jest.resetModules();
    }
  }

  it("accepte un PEM valide avec DATABASE_SSL=true et DATABASE_URL", () => {
    expect(() =>
      loadConfig({
        ...BASE_ENV,
        DATABASE_URL: VALID_DB_URL,
        DATABASE_SSL: "true",
        DATABASE_SSL_CA_FILE: CA_VALID_FILE,
      }),
    ).not.toThrow();
  });

  it("refuse un chemin de fichier inexistant (fail-closed, sans contenu affiché)", () => {
    expect(() =>
      loadConfig({
        ...BASE_ENV,
        DATABASE_URL: VALID_DB_URL,
        DATABASE_SSL: "true",
        DATABASE_SSL_CA_FILE: path.join(os.tmpdir(), `absent-${process.pid}.pem`),
      }),
    ).toThrow();
  });

  it("refuse un fichier lisible sans certificat PEM", () => {
    expect(() =>
      loadConfig({
        ...BASE_ENV,
        DATABASE_URL: VALID_DB_URL,
        DATABASE_SSL: "true",
        DATABASE_SSL_CA_FILE: CA_INVALID_FILE,
      }),
    ).toThrow();
  });

  it("refuse un fichier vide", () => {
    expect(() =>
      loadConfig({
        ...BASE_ENV,
        DATABASE_URL: VALID_DB_URL,
        DATABASE_SSL: "true",
        DATABASE_SSL_CA_FILE: CA_EMPTY_FILE,
      }),
    ).toThrow();
  });

  it("refuse un faux PEM : marqueurs BEGIN/END présents mais corps invalide (non X.509)", () => {
    expect(() =>
      loadConfig({
        ...BASE_ENV,
        DATABASE_URL: VALID_DB_URL,
        DATABASE_SSL: "true",
        DATABASE_SSL_CA_FILE: CA_MALFORMED_FILE,
      }),
    ).toThrow();
  });

  it("accepte un bundle de plusieurs certificats valides (CA publiques Node)", () => {
    // La fixture valide contient deux certificats racines concaténés :
    // le bundle multi-certificats doit être accepté tel quel.
    expect(() =>
      loadConfig({
        ...BASE_ENV,
        DATABASE_URL: VALID_DB_URL,
        DATABASE_SSL: "true",
        DATABASE_SSL_CA_FILE: CA_VALID_FILE,
      }),
    ).not.toThrow();
  });

  it("refuse DATABASE_SSL_CA_FILE sans DATABASE_URL", () => {
    expect(() =>
      loadConfig({ ...BASE_ENV, DATABASE_SSL_CA_FILE: CA_VALID_FILE }),
    ).toThrow();
  });

  it("refuse DATABASE_SSL_CA_FILE avec DATABASE_SSL=false", () => {
    expect(() =>
      loadConfig({
        ...BASE_ENV,
        DATABASE_URL: VALID_DB_URL,
        DATABASE_SSL_CA_FILE: CA_VALID_FILE,
      }),
    ).toThrow();
  });

  it("accepte l'absence de la variable (CA publiques Node.js)", () => {
    expect(() =>
      loadConfig({ ...BASE_ENV, DATABASE_URL: VALID_DB_URL, DATABASE_SSL: "true" }),
    ).not.toThrow();
  });
});
