import type { Pool, QueryResult } from "pg";
import { PgScanStore, BookingNotFoundError } from "../src/repositories/qr-scan";

/** Crée un mock minimal de pool.query dont on contrôle le résultat ou l'erreur. */
function makePool(impl: () => Promise<Partial<QueryResult>>): Pool {
  return { query: jest.fn().mockImplementation(impl) } as unknown as Pool;
}

const JTI = "jti-test-00000000-0000-0000-0000-000000000001";
const BOOKING_ID = "44444444-4444-4444-8444-444444444444";

describe("PgScanStore.markUsed", () => {
  it("retourne true lors du premier scan (rowCount === 1)", async () => {
    const pool = makePool(async () => ({ rowCount: 1, rows: [{ id: "uuid-scan" }] }));
    const store = new PgScanStore(pool);
    expect(await store.markUsed(JTI, BOOKING_ID)).toBe(true);
  });

  it("retourne false en cas de rejeu (rowCount === 0, ON CONFLICT DO NOTHING)", async () => {
    const pool = makePool(async () => ({ rowCount: 0, rows: [] }));
    const store = new PgScanStore(pool);
    expect(await store.markUsed(JTI, BOOKING_ID)).toBe(false);
  });

  it("transmet jti en $1 et bookingId en $2 à pool.query", async () => {
    const pool = makePool(async () => ({ rowCount: 1, rows: [{ id: "uuid-scan" }] }));
    const store = new PgScanStore(pool);
    await store.markUsed(JTI, BOOKING_ID);

    const mockFn = (pool.query as jest.Mock);
    expect(mockFn).toHaveBeenCalledTimes(1);
    const [sql, params] = mockFn.mock.calls[0] as [string, string[]];
    // Vérifie que la requête est un INSERT avec ON CONFLICT (pas un UPDATE/DELETE).
    expect(sql).toMatch(/INSERT\s+INTO\s+qr_scans/i);
    expect(sql).toMatch(/ON\s+CONFLICT\s*\(jti\)\s+DO\s+NOTHING/i);
    expect(sql).toMatch(/RETURNING\s+id/i);
    expect(params[0]).toBe(JTI);
    expect(params[1]).toBe(BOOKING_ID);
  });

  it("lève BookingNotFoundError pour le code PostgreSQL 23503", async () => {
    const fkError = Object.assign(new Error("insert or update on table violates foreign key"), {
      code: "23503",
    });
    const pool = makePool(async () => { throw fkError; });
    const store = new PgScanStore(pool);

    await expect(store.markUsed(JTI, BOOKING_ID)).rejects.toBeInstanceOf(BookingNotFoundError);
    // Le message ne doit pas exposer le SQL brut ni le nom de la table.
    await expect(store.markUsed(JTI, BOOKING_ID)).rejects.toMatchObject({
      name: "BookingNotFoundError",
      message: expect.stringContaining(BOOKING_ID),
    });
  });

  it("propage les autres erreurs DB sans les avaler", async () => {
    const connectionError = Object.assign(new Error("connection refused"), { code: "ECONNREFUSED" });
    const pool = makePool(async () => { throw connectionError; });
    const store = new PgScanStore(pool);

    // L'erreur doit remonter telle quelle : le scan est refusé, jamais accepté.
    await expect(store.markUsed(JTI, BOOKING_ID)).rejects.toThrow("connection refused");
    // Et ce n'est pas une BookingNotFoundError.
    await expect(store.markUsed(JTI, BOOKING_ID)).rejects.not.toBeInstanceOf(BookingNotFoundError);
  });
});
