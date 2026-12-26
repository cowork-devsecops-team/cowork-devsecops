import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";

export type PaymentStatus = "pending" | "succeeded" | "failed";

export interface PaymentRecord {
  id: string;
  bookingId: string;
  providerRef: string | null;
  idempotencyKeyHash: string;
  amountCents: number;
  currency: string;
  status: PaymentStatus;
  checkoutUrl: string | null;
}

export interface PaymentDraft {
  bookingId: string;
  userId: string;
  idempotencyKeyHash: string;
}

export type ReservePaymentResult =
  | { kind: "created" | "existing"; payment: PaymentRecord }
  | { kind: "not_found" | "conflict" };

export type PaymentWebhookResult = "applied" | "duplicate" | "invalid_transition" | "not_found";

export interface PaymentsRepository {
  reserve(draft: PaymentDraft): Promise<ReservePaymentResult>;
  setCheckoutSession(
    paymentId: string,
    providerRef: string,
    checkoutUrl: string,
  ): Promise<PaymentRecord | undefined>;
  findForOwner(bookingId: string, userId: string): Promise<PaymentRecord | undefined>;
  applyWebhook(
    eventId: string,
    providerRef: string,
    nextStatus: Exclude<PaymentStatus, "pending">,
  ): Promise<PaymentWebhookResult>;
}

interface PaymentRow {
  id: string;
  booking_id: string;
  provider_ref: string | null;
  idempotency_key: string;
  amount_cents: number;
  currency: string;
  status: PaymentStatus;
  checkout_url: string | null;
}

function mapPayment(row: PaymentRow): PaymentRecord {
  return {
    id: row.id,
    bookingId: row.booking_id,
    providerRef: row.provider_ref,
    idempotencyKeyHash: row.idempotency_key,
    amountCents: row.amount_cents,
    currency: row.currency,
    status: row.status,
    checkoutUrl: row.checkout_url,
  };
}

const PAYMENT_COLUMNS =
  "id, booking_id, provider_ref, idempotency_key, amount_cents, currency, status, checkout_url";

async function rollback(client: PoolClient): Promise<void> {
  await client.query("ROLLBACK");
}

function hasPgCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error
    && (error as { code: unknown }).code === code;
}

// [SÉCURITÉ : idempotence] Le prix est lu et le paiement réservé sous verrou PostgreSQL.
export class PgPaymentsRepository implements PaymentsRepository {
  constructor(private readonly pool: Pool) {}

  async reserve(draft: PaymentDraft): Promise<ReservePaymentResult> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const bookingResult = await client.query<{
        id: string;
        user_id: string;
        total_cents: number;
        status: string;
      }>(
        `SELECT id, user_id, total_cents, status
         FROM bookings WHERE id = $1::uuid FOR UPDATE`,
        [draft.bookingId],
      );
      const booking = bookingResult.rows[0];
      if (!booking || booking.user_id !== draft.userId) {
        await client.query("ROLLBACK");
        return { kind: "not_found" };
      }
      if (booking.status !== "pending" || booking.total_cents <= 0) {
        await client.query("ROLLBACK");
        return { kind: "conflict" };
      }

      const sameKeyResult = await client.query<PaymentRow>(
        `SELECT ${PAYMENT_COLUMNS} FROM payments WHERE idempotency_key = $1`,
        [draft.idempotencyKeyHash],
      );
      const sameKey = sameKeyResult.rows[0];
      if (sameKey) {
        const matches = sameKey.booking_id === draft.bookingId
          && sameKey.amount_cents === booking.total_cents;
        await client.query("COMMIT");
        return matches
          ? { kind: "existing", payment: mapPayment(sameKey) }
          : { kind: "conflict" };
      }

      const activeResult = await client.query<PaymentRow>(
        `SELECT ${PAYMENT_COLUMNS}
         FROM payments
         WHERE booking_id = $1::uuid AND status = 'pending'
         ORDER BY created_at DESC, id DESC
         LIMIT 1`,
        [draft.bookingId],
      );
      if (activeResult.rows[0]) {
        await client.query("COMMIT");
        return { kind: "conflict" };
      }

      const id = randomUUID();
      const inserted = await client.query<PaymentRow>(
        `INSERT INTO payments
          (id, booking_id, provider_ref, idempotency_key,
           amount_cents, currency, status, checkout_url, created_at, updated_at)
          VALUES ($1::uuid, $2::uuid, NULL, $3, $4, 'MAD', 'pending', NULL, now(), now())
         RETURNING ${PAYMENT_COLUMNS}`,
        [id, draft.bookingId, draft.idempotencyKeyHash, booking.total_cents],
      );
      const payment = inserted.rows[0];
      if (!payment) throw new Error("INSERT payments : aucune ligne retournée");
      await client.query("COMMIT");
      return { kind: "created", payment: mapPayment(payment) };
    } catch (error) {
      try {
        await rollback(client);
      } catch (rollbackError) {
        throw new AggregateError([error, rollbackError], "Échec de la réservation et de son rollback", {
          cause: rollbackError,
        });
      }
      if (hasPgCode(error, "23505")) return { kind: "conflict" };
      throw error;
    } finally {
      client.release();
    }
  }

  async setCheckoutSession(
    paymentId: string,
    providerRef: string,
    checkoutUrl: string,
  ): Promise<PaymentRecord | undefined> {
    const result = await this.pool.query<PaymentRow>(
      `UPDATE payments
       SET provider_ref = $1, checkout_url = $2, updated_at = now()
       WHERE id = $3::uuid AND status = 'pending'
         AND (provider_ref IS NULL OR provider_ref = $1)
         AND (checkout_url IS NULL OR checkout_url = $2)
       RETURNING ${PAYMENT_COLUMNS}`,
      [providerRef, checkoutUrl, paymentId],
    );
    const row = result.rows[0];
    return row ? mapPayment(row) : undefined;
  }

  async findForOwner(bookingId: string, userId: string): Promise<PaymentRecord | undefined> {
    const result = await this.pool.query<PaymentRow>(
      `SELECT p.id, p.booking_id, p.provider_ref, p.idempotency_key,
              p.amount_cents, p.currency, p.status, p.checkout_url
       FROM payments p
       JOIN bookings b ON b.id = p.booking_id
       WHERE p.booking_id = $1::uuid AND b.user_id = $2::uuid
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT 1`,
      [bookingId, userId],
    );
    const row = result.rows[0];
    return row ? mapPayment(row) : undefined;
  }

  // [SÉCURITÉ : webhook atomique] Le reçu, le paiement et la réservation changent dans une transaction unique.
  async applyWebhook(
    eventId: string,
    providerRef: string,
    nextStatus: Exclude<PaymentStatus, "pending">,
  ): Promise<PaymentWebhookResult> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const paymentResult = await client.query<PaymentRow>(
        `SELECT ${PAYMENT_COLUMNS} FROM payments WHERE provider_ref = $1 FOR UPDATE`,
        [providerRef],
      );
      const payment = paymentResult.rows[0];
      if (!payment) {
        await client.query("ROLLBACK");
        return "not_found";
      }

      const existingEvent = await client.query(
        "SELECT event_id FROM payment_webhook_events WHERE event_id = $1",
        [eventId],
      );
      if (existingEvent.rowCount) {
        await client.query("COMMIT");
        return "duplicate";
      }

      if (payment.status !== "pending") {
        if (payment.status !== nextStatus) {
          await client.query("ROLLBACK");
          return "invalid_transition";
        }
        await client.query(
          "INSERT INTO payment_webhook_events (event_id, payment_id) VALUES ($1, $2::uuid)",
          [eventId, payment.id],
        );
        await client.query("COMMIT");
        return "duplicate";
      }

      if (nextStatus === "succeeded") {
        const booking = await client.query(
          `UPDATE bookings SET status = 'paid'
           WHERE id = $1::uuid AND status = 'pending'
           RETURNING id`,
          [payment.booking_id],
        );
        if (!booking.rowCount) {
          await client.query("ROLLBACK");
          return "invalid_transition";
        }
      }

      await client.query(
        `UPDATE payments SET status = $1, updated_at = now()
         WHERE id = $2::uuid AND status = 'pending'`,
        [nextStatus, payment.id],
      );
      await client.query(
        "INSERT INTO payment_webhook_events (event_id, payment_id) VALUES ($1, $2::uuid)",
        [eventId, payment.id],
      );
      await client.query("COMMIT");
      return "applied";
    } catch (error) {
      try {
        await rollback(client);
      } catch (rollbackError) {
        throw new AggregateError([error, rollbackError], "Échec de la confirmation et de son rollback", {
          cause: rollbackError,
        });
      }
      throw error;
    } finally {
      client.release();
    }
  }
}
