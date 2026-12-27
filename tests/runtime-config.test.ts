/**
 * Tests d'exécution — trust proxy Express et options du Pool PostgreSQL.
 *
 * Ces tests vérifient le branchement réel (app.set / new Pool) sans ouvrir
 * de connexion réseau ni toucher à une base : le module pg est remplacé par
 * un stub qui capture uniquement les arguments du constructeur Pool.
 */

import type { Express } from "express";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as tls from "node:tls";
import { isValidPemCertificateBundle, pemCertificateBlocks } from "../src/pem-ca";

// Le stub remplace Pool : aucune connexion n'est tentée pendant les tests.
jest.mock("pg", () => ({ Pool: jest.fn().mockImplementation(() => ({ on: jest.fn(), end: jest.fn().mockResolvedValue(undefined) })) }));

import { Pool } from "pg";
import { poolOptions, createPool } from "../src/pg";
import { createApp } from "../src/app";
import { config } from "../src/config";

const VALID_DB_URL = "postgresql://cowork_app:secret@localhost:5433/cowork";

// Fixtures pour DATABASE_SSL_CA_FILE : fichiers temporaires créés par le test.
// Le bundle valide provient des certificats racines publics de Node
// (tls.rootCertificates) : réels et parsables, publics donc non secrets ;
// le faux PEM porte les marqueurs BEGIN/END avec un corps invalide.
const CA_FILE = path.join(os.tmpdir(), `cowork-runtime-ca-${process.pid}.pem`);
const CA_MALFORMED_FILE = path.join(os.tmpdir(), `cowork-runtime-malformed-${process.pid}.pem`);
const CA_MISSING_FILE = path.join(os.tmpdir(), `cowork-runtime-absent-${process.pid}.pem`);
const VALID_CERT_PEM = tls.rootCertificates[0] ?? "";
const VALID_BUNDLE_PEM = tls.rootCertificates.slice(0, 2).join("\n");
const MALFORMED_PEM = "-----BEGIN CERTIFICATE-----\nceci-n-est-pas-un-certificat-valide\n-----END CERTIFICATE-----\n";

beforeAll(() => {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin de fixture temporaire construit par le test.
  fs.writeFileSync(CA_FILE, VALID_BUNDLE_PEM, "utf8");
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- chemin de fixture temporaire construit par le test.
  fs.writeFileSync(CA_MALFORMED_FILE, MALFORMED_PEM, "utf8");
});

afterAll(() => {
  fs.rmSync(CA_FILE, { force: true });
  fs.rmSync(CA_MALFORMED_FILE, { force: true });
});

describe("poolOptions / createPool — TLS PostgreSQL", () => {
  it("retourne null sans DATABASE_URL (comportement local conservé)", () => {
    expect(poolOptions({ databaseUrl: undefined, databaseSsl: false })).toBeNull();
  });

  it("sans TLS : options sans propriété ssl (connexion locale inchangée)", () => {
    const opts = poolOptions({ databaseUrl: VALID_DB_URL, databaseSsl: false });
    expect(opts).toEqual({ connectionString: VALID_DB_URL });
    expect(opts && "ssl" in opts).toBe(false);
  });

  it("avec TLS : ssl exige la vérification du certificat (rejectUnauthorized true)", () => {
    const opts = poolOptions({ databaseUrl: VALID_DB_URL, databaseSsl: true });
    expect(opts).toEqual({
      connectionString: VALID_DB_URL,
      ssl: { rejectUnauthorized: true },
    });
  });

  it("createPool ne construit aucun Pool sans DATABASE_URL", () => {
    expect(createPool({ databaseUrl: undefined, databaseSsl: false })).toBeUndefined();
    expect(Pool).not.toHaveBeenCalled();
  });

  it("createPool transmet les options TLS au constructeur de Pool", () => {
    const created = createPool({ databaseUrl: VALID_DB_URL, databaseSsl: true });
    expect(created).toBeDefined();
    expect(Pool).toHaveBeenCalledWith({
      connectionString: VALID_DB_URL,
      ssl: { rejectUnauthorized: true },
    });
  });

  it("createPool transmet une connexion sans ssl quand TLS est désactivé", () => {
    (Pool as unknown as jest.Mock).mockClear();
    createPool({ databaseUrl: VALID_DB_URL, databaseSsl: false });
    expect(Pool).toHaveBeenCalledWith({ connectionString: VALID_DB_URL });
  });

  it("avec CA privé : ssl porte rejectUnauthorized true et ca égal au PEM chargé", () => {
    const opts = poolOptions({
      databaseUrl: VALID_DB_URL,
      databaseSsl: true,
      databaseSslCaFile: CA_FILE,
    });
    expect(opts && opts.ssl).toEqual({ rejectUnauthorized: true, ca: VALID_BUNDLE_PEM });
  });

  it("sans CA privé : ssl reste { rejectUnauthorized: true } sans propriété ca", () => {
    const opts = poolOptions({ databaseUrl: VALID_DB_URL, databaseSsl: true });
    expect(opts && opts.ssl).toEqual({ rejectUnauthorized: true });
    expect(opts && opts.ssl && "ca" in opts.ssl).toBe(false);
  });

  it("createPool transmet ssl.ca au constructeur de Pool", () => {
    (Pool as unknown as jest.Mock).mockClear();
    createPool({ databaseUrl: VALID_DB_URL, databaseSsl: true, databaseSslCaFile: CA_FILE });
    expect(Pool).toHaveBeenCalledWith({
      connectionString: VALID_DB_URL,
      ssl: { rejectUnauthorized: true, ca: VALID_BUNDLE_PEM },
    });
  });

  it("CA privé fourni sans TLS actif : échec explicite (fail-closed)", () => {
    expect(() =>
      poolOptions({ databaseUrl: VALID_DB_URL, databaseSsl: false, databaseSslCaFile: CA_FILE }),
    ).toThrow("DATABASE_SSL_CA_FILE exige DATABASE_SSL=true");
  });

  it("CA privé fourni sans DATABASE_URL : échec explicite", () => {
    expect(() =>
      poolOptions({ databaseSsl: true, databaseSslCaFile: CA_FILE }),
    ).toThrow("DATABASE_SSL_CA_FILE exige une DATABASE_URL");
  });

  it("CA privé illisible : échec bloquant sans exposer de contenu", () => {
    expect(() =>
      poolOptions({
        databaseUrl: VALID_DB_URL,
        databaseSsl: true,
        databaseSslCaFile: CA_MISSING_FILE,
      }),
    ).toThrow("DATABASE_SSL_CA_FILE introuvable ou illisible");
  });

  it("faux PEM (marqueurs BEGIN/END, corps invalide) : échec bloquant côté fabrique du Pool", () => {
    expect(() =>
      poolOptions({
        databaseUrl: VALID_DB_URL,
        databaseSsl: true,
        databaseSslCaFile: CA_MALFORMED_FILE,
      }),
    ).toThrow("DATABASE_SSL_CA_FILE n'est pas un PEM de certificat");
  });
});

describe("isValidPemCertificateBundle — validation X.509 réelle des blocs PEM", () => {
  it("refuse une chaîne vide", () => {
    expect(isValidPemCertificateBundle("")).toBe(false);
  });

  it("refuse un contenu sans bloc CERTIFICATE complet", () => {
    expect(isValidPemCertificateBundle("texte sans marqueurs pem")).toBe(false);
    expect(pemCertificateBlocks("texte sans marqueurs pem")).toEqual([]);
  });

  it("refuse un bloc avec marqueurs BEGIN/END mais corps non parsable en X.509", () => {
    expect(isValidPemCertificateBundle(MALFORMED_PEM)).toBe(false);
    expect(pemCertificateBlocks(MALFORMED_PEM).length).toBe(1);
  });

  it("accepte un certificat racine public de Node (X.509 réel)", () => {
    expect(isValidPemCertificateBundle(VALID_CERT_PEM)).toBe(true);
  });

  it("accepte un bundle de plusieurs certificats valides et détecte chaque bloc", () => {
    expect(isValidPemCertificateBundle(VALID_BUNDLE_PEM)).toBe(true);
    expect(pemCertificateBlocks(VALID_BUNDLE_PEM).length).toBe(2);
  });

  it("refuse un certificat valide suivi d'un bloc BEGIN CERTIFICATE tronqué", () => {
    const truncated = `${VALID_CERT_PEM}\n-----BEGIN CERTIFICATE-----\n`;
    expect(isValidPemCertificateBundle(truncated)).toBe(false);
    expect(pemCertificateBlocks(truncated).length).toBe(1);
  });
});

describe("app.set('trust proxy') — branchement Express", () => {
  it("vaut false par défaut en local (aucun proxy de confiance)", () => {
    const app: Express = createApp();
    expect(app.get("trust proxy")).toBe(false);
  });

  it("reflète TRUST_PROXY depuis l'environnement lors du chargement du module", () => {
    const saved = { ...process.env };
    process.env.TRUST_PROXY = "2";
    jest.resetModules();
    let app: Express | undefined;
    try {
      // require() synchrone nécessaire pour recharger app -> config avec l'env.
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- require synchrone exigé par jest.isolateModules.
        const mod = require("../src/app") as { createApp: () => Express };
        app = mod.createApp();
      });
    } finally {
      if ("TRUST_PROXY" in saved) {
        process.env.TRUST_PROXY = saved.TRUST_PROXY;
      } else {
        delete process.env.TRUST_PROXY;
      }
      jest.resetModules();
    }
    expect(app && app.get("trust proxy")).toBe(2);
  });

  it("expose la configuration validée (trustProxy false|loopback|entier, databaseSsl booléen)", () => {
    // Union Roles A+B : false/loopback (Role A) ou entier >= 0 (Role B, ingress Azure).
    expect(
      config.trustProxy === false ||
        config.trustProxy === "loopback" ||
        (typeof config.trustProxy === "number" && Number.isInteger(config.trustProxy) && config.trustProxy >= 0),
    ).toBe(true);
    expect(typeof config.databaseSsl).toBe("boolean");
  });
});
