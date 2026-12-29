import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { PgPaymentsRepository } from "../../src/repositories/payments";

const databaseUrl = process.env.TEST_DATABASE_URL;
const describePg = databaseUrl ? describe : describe.skip;

describePg("PgPaymentsRepository (intégration PostgreSQL)", () => {
  const pool = new Pool({ connectionString: databaseUrl });
  const payments = new PgPaymentsRepository(pool);

  afterAll(async () => {
    await pool.end();
  });

  async function seedBooking(totalCents = 2500) {
    const userId = randomUUID();
    const spaceId = randomUUID();
    const bookingId = randomUUID();
    await pool.query(
      "INSERT INTO users (id, email, password_hash, role) VALUES ($1, $2, $3, 'user')",
      [userId, `pay-${userId}@example.invalid`, "test-hash"],
    );
    await pool.query(
      "INSERT INTO spaces (id, name, capacity, price_per_hour_cents) VALUES ($1, $2, 2, $3)",
      [spaceId, "Salle PG Test", totalCents],
    );
    await pool.query(
      `INSERT INTO bookings (id, user_id, space_id, starts_at, ends_at, status, total_cents)
       VALUES ($1, $2, $3, '2027-12-20T09:00:00Z', '2027-12-20T10:00:00Z', 'pending', $4)`,
      [bookingId, userId, spaceId, totalCents],
    );
    return { userId, spaceId, bookingId };
  }

  it("réserve, empêche les doublons, applique le webhook atomiquement et bloque le rejeu", async () => {
    const { userId, bookingId } = await seedBooking(4500);
    const keyHash = `hash_${randomUUID()}`;
    const providerRef = `pay_${randomUUID().replaceAll("-", "")}`;

    const created = await payments.reserve({ bookingId, userId, idempotencyKeyHash: keyHash });
    expect(created.kind).toBe("created");
    if (created.kind !== "created") return;
    expect(created.payment.amountCents).toBe(4500);
    expect(created.payment.currency).toBe("MAD");

    const replayed = await payments.reserve({ bookingId, userId, idempotencyKeyHash: keyHash });
    expect(replayed.kind).toBe("existing");

    const secondKey = await payments.reserve({
      bookingId,
      userId,
      idempotencyKeyHash: `hash_${randomUUID()}`,
    });
    expect(secondKey.kind).toBe("conflict");

    const saved = await payments.setCheckoutSession(created.payment.id, providerRef, null);
    expect(saved?.providerRef).toBe(providerRef);

    const eventId = `evt_${randomUUID()}`;
    expect(await payments.applyWebhook(eventId, providerRef, "succeeded")).toBe("applied");
    expect(await payments.applyWebhook(eventId, providerRef, "succeeded")).toBe("duplicate");
    expect(await payments.applyWebhook(`evt_${randomUUID()}`, providerRef, "failed")).toBe("invalid_transition");

    const bookingRow = await pool.query<{ status: string }>(
      "SELECT status FROM bookings WHERE id = $1",
      [bookingId],
    );
    expect(bookingRow.rows[0]?.status).toBe("paid");
  });
});
