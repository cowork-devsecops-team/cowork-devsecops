import type { Pool, PoolClient } from "pg";
import { PgBookingsRepository } from "../src/repositories/pg-bookings";

const space = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Test room",
  kind: "meeting_room" as const,
  capacity: 6,
  hourlyRateCents: 2750,
  currency: "MAD",
};
const draft = {
  space,
  userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  startsAt: new Date("2042-06-15T09:00:00.000Z"),
  endsAt: new Date("2042-06-15T10:00:00.000Z"),
};
const availabilityResult = { rows: [{ id: "availability-id" }], rowCount: 1 };
const bookingResult = {
  rows: [{
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    space_id: space.id,
    user_id: draft.userId,
    starts_at: draft.startsAt,
    ends_at: draft.endsAt,
    total_cents: 2750,
    status: "pending" as const,
  }],
  rowCount: 1,
};

function repositoryFor(client: PoolClient): PgBookingsRepository {
  const pool = { connect: jest.fn().mockResolvedValue(client) } as unknown as Pool;
  return new PgBookingsRepository(pool);
}

function clientFor(responses: unknown[]): PoolClient {
  const query = jest.fn().mockImplementation(() => {
    const response = responses.shift();
    return response instanceof Error ? Promise.reject(response) : Promise.resolve(response);
  });
  return { query, release: jest.fn() } as unknown as PoolClient;
}

describe("PgBookingsRepository.create transaction cleanup", () => {
  it("libère normalement une transaction réussie", async () => {
    const client = clientFor([
      {},
      {},
      availabilityResult,
      bookingResult,
      {},
    ]);

    await expect(repositoryFor(client).create(draft)).resolves.toMatchObject({
      id: bookingResult.rows[0].id,
      priceCents: 2750,
      currency: "MAD",
      status: "pending",
    });
    expect(client.query).toHaveBeenNthCalledWith(5, "COMMIT");
    expect(client.release).toHaveBeenCalledTimes(1);
    expect(client.release).toHaveBeenCalledWith();
  });

  it("libère normalement après une erreur métier et un rollback réussi", async () => {
    const exclusionError = Object.assign(new Error("booking overlap"), { code: "23P01" });
    const client = clientFor([
      {},
      {},
      availabilityResult,
      exclusionError,
      {},
    ]);

    await expect(repositoryFor(client).create(draft)).resolves.toBeUndefined();
    expect(client.query).toHaveBeenNthCalledWith(5, "ROLLBACK");
    expect(client.release).toHaveBeenCalledTimes(1);
    expect(client.release).toHaveBeenCalledWith();
  });

  it("préserve les deux erreurs et invalide le client si le rollback échoue", async () => {
    const originalError = Object.assign(new Error("booking insert failed"), { code: "23503" });
    const rollbackError = new Error("rollback connection failure");
    const client = clientFor([
      {},
      {},
      availabilityResult,
      originalError,
      rollbackError,
    ]);

    let thrown: unknown;
    try {
      await repositoryFor(client).create(draft);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(AggregateError);
    expect((thrown as AggregateError).errors).toEqual([originalError, rollbackError]);
    expect((thrown as AggregateError).cause).toBe(rollbackError);
    expect(client.release).toHaveBeenCalledTimes(1);
    expect(client.release).toHaveBeenCalledWith(rollbackError);
  });
});
