/**
 * Vérifie que le gestionnaire "error" enregistré par createPool sur le Pool
 * pgNode enregistre l'erreur via logger.error sans jamais exposer la chaîne
 * de connexion, et sans propager l'exception au processus appelant.
 */

import { createPool, type PoolConfigInput } from "../src/pg";
import * as loggerModule from "../src/logger";

jest.mock("../src/logger", () => ({
  logger: { error: jest.fn() },
}));

const cfg: PoolConfigInput = {
  databaseUrl: "postgresql://user:password@localhost:5432/testdb",
  databaseSsl: false,
};

describe("createPool – gestionnaire d'erreur sur le pool inactif", () => {
  it("ne lève rien et appelle logger.error avec le bon message", async () => {
    const pool = createPool(cfg);
    // createPool ne retourne undefined que si databaseUrl est absent.
    expect(pool).toBeDefined();
    if (!pool) throw new Error("Pool non créé");
    const p = pool;

    // Émettre l'erreur de façon synchrone : le gestionnaire est appelé immédiatement.
    expect(() => {
      p.emit("error", new Error("boom"));
    }).not.toThrow();

    const errorMock = (loggerModule.logger.error as jest.Mock);

    // logger.error doit avoir été appelé exactement une fois.
    expect(errorMock).toHaveBeenCalledTimes(1);

    // Premier argument : objet contenant { message: "boom" }.
    const [firstArg, secondArg] = errorMock.mock.calls[0] as [unknown, unknown];
    expect(firstArg).toMatchObject({ message: "boom" });

    // Deuxième argument : libellé de l'événement.
    expect(secondArg).toBe("pg_pool_idle_client_error");

    // Aucun argument ne doit contenir la chaîne de connexion.
    const allArgs = errorMock.mock.calls[0] as unknown[];
    for (const arg of allArgs) {
      const serialized = typeof arg === "string" ? arg : JSON.stringify(arg);
      expect(serialized).not.toContain(cfg.databaseUrl);
    }

    await p.end();
  });
});
