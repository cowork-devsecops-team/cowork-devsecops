import { isQrKeyAllowed, EXAMPLE_QR_KEY } from "../src/config";

const VALID_KEY = "une-cle-suffisamment-longue-pour-la-prod-00";
const SHORT_KEY = "trop-courte";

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
      loadConfig({ NODE_ENV: "production", QR_SIGNING_KEY: EXAMPLE_QR_KEY }),
    ).toThrow();
  });

  it("accepte une clé valide en production", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "production", QR_SIGNING_KEY: VALID_KEY, METRICS_TOKEN: "m".repeat(40) }),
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
