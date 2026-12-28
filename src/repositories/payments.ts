import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { BookingsRepository } from "./bookings";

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
  /** Utilisé uniquement par InMemoryPaymentsRepository pour les tests unitaires sans PostgreSQL. */
  amountCents?: number;
  currency?: string;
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
    checkoutUrl: string | null,
  ): Promise<PaymentRecord | undefined>;
  findForOwner(bookingId: string, userId: string): Promise<PaymentRecord | undefined>;
  findByProviderRef(providerRef: string): Promise<PaymentRecord | undefined>;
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
    currency: row.currency.trim(),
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

// [SÉCURITÉ : PostgreSQL uniquement] Le prix est lu sous verrou FOR UPDATE et toute transition
// paiement/réservation/webhook est atomique. Aucune dépendance ni repli SQLite.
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

      const pendingResult = await client.query<PaymentRow>(
        `SELECT ${PAYMENT_COLUMNS} FROM payments
         WHERE booking_id = $1::uuid AND status = 'pending' LIMIT 1`,
        [draft.bookingId],
      );
      if (pendingResult.rows[0]) {
        await client.query("ROLLBACK");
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
    checkoutUrl: string | null,
  ): Promise<PaymentRecord | undefined> {
    const result = await this.pool.query<PaymentRow>(
      `UPDATE payments
       SET provider_ref = $1, checkout_url = $2, updated_at = now()
       WHERE id = $3::uuid AND status = 'pending'
         AND (provider_ref IS NULL OR provider_ref = $1)
         AND (checkout_url IS NULL OR checkout_url = $2 OR $2 IS NULL)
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

  async findByProviderRef(providerRef: string): Promise<PaymentRecord | undefined> {
    const result = await this.pool.query<PaymentRow>(
      `SELECT ${PAYMENT_COLUMNS} FROM payments WHERE provider_ref = $1`,
      [providerRef],
    );
    const row = result.rows[0];
    return row ? mapPayment(row) : undefined;
  }

  // [SÉCURITÉ : webhook atomique] L'événement dédupliqué, le statut de paiement et le passage
  // de la réservation à 'paid' sont exécutés dans une seule transaction PostgreSQL.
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

// [TEST : dépôt en mémoire sans SQLite] Utilisé par les tests unitaires et le mode dev sans DATABASE_URL.
export class InMemoryPaymentsRepository implements PaymentsRepository {
  private readonly records = new Map<string, PaymentRecord & { userId: string; createdAt: number }>();
  private readonly webhookEvents = new Set<string>();
  private sequence = 0;

  constructor(private readonly bookings?: BookingsRepository) {}

  async reserve(draft: PaymentDraft): Promise<ReservePaymentResult> {
    let amountCents = draft.amountCents ?? 0;
    let currency = draft.currency ?? "MAD";

    if (this.bookings) {
      const booking = await this.bookings.findById(draft.bookingId);
      if (!booking || booking.userId !== draft.userId) return { kind: "not_found" };
      if (booking.status !== "pending" || booking.priceCents <= 0) return { kind: "conflict" };
      amountCents = booking.priceCents;
      currency = booking.currency;
    }

    for (const existing of this.records.values()) {
      if (existing.idempotencyKeyHash === draft.idempotencyKeyHash) {
        if (existing.bookingId === draft.bookingId && existing.amountCents === amountCents) {
          return { kind: "existing", payment: this.toPublic(existing) };
        }
        return { kind: "conflict" };
      }
    }

    for (const existing of this.records.values()) {
      if (existing.bookingId === draft.bookingId && existing.status === "pending") {
        return { kind: "conflict" };
      }
    }

    const id = randomUUID();
    const record: PaymentRecord & { userId: string; createdAt: number } = {
      id,
      bookingId: draft.bookingId,
      userId: draft.userId,
      providerRef: null,
      idempotencyKeyHash: draft.idempotencyKeyHash,
      amountCents,
      currency,
      status: "pending",
      checkoutUrl: null,
      createdAt: ++this.sequence,
    };
    this.records.set(id, record);
    return { kind: "created", payment: this.toPublic(record) };
  }

  async setCheckoutSession(
    paymentId: string,
    providerRef: string,
    checkoutUrl: string | null,
  ): Promise<PaymentRecord | undefined> {
    const existing = this.records.get(paymentId);
    if (!existing || existing.status !== "pending") return undefined;
    if (existing.providerRef && existing.providerRef !== providerRef) return undefined;
    if (existing.checkoutUrl && checkoutUrl && existing.checkoutUrl !== checkoutUrl) return undefined;
    existing.providerRef = providerRef;
    if (checkoutUrl !== null) existing.checkoutUrl = checkoutUrl;
    return this.toPublic(existing);
  }

  async findForOwner(bookingId: string, userId: string): Promise<PaymentRecord | undefined> {
    let latest: (PaymentRecord & { userId: string; createdAt: number }) | undefined;
    for (const record of this.records.values()) {
      if (record.bookingId === bookingId && record.userId === userId) {
        if (!latest || record.createdAt > latest.createdAt) latest = record;
      }
    }
    return latest ? this.toPublic(latest) : undefined;
  }

  async findByProviderRef(providerRef: string): Promise<PaymentRecord | undefined> {
    for (const record of this.records.values()) {
      if (record.providerRef === providerRef) return this.toPublic(record);
    }
    return undefined;
  }

  async applyWebhook(
    eventId: string,
    providerRef: string,
    nextStatus: Exclude<PaymentStatus, "pending">,
  ): Promise<PaymentWebhookResult> {
    let payment: (PaymentRecord & { userId: string; createdAt: number }) | undefined;
    for (const record of this.records.values()) {
      if (record.providerRef === providerRef) {
        payment = record;
        break;
      }
    }
    if (!payment) return "not_found";
    if (this.webhookEvents.has(eventId)) return "duplicate";

    if (payment.status !== "pending") {
      if (payment.status !== nextStatus) return "invalid_transition";
      this.webhookEvents.add(eventId);
      return "duplicate";
    }

    if (nextStatus === "succeeded" && this.bookings) {
      const booking = await this.bookings.findById(payment.bookingId);
      if (!booking || booking.status !== "pending") return "invalid_transition";
      await this.bookings.markPaid(payment.bookingId);
    }

    payment.status = nextStatus;
    this.webhookEvents.add(eventId);
    return "applied";
  }

  private toPublic(record: PaymentRecord & { userId: string; createdAt: number }): PaymentRecord {
    return {
      id: record.id,
      bookingId: record.bookingId,
      providerRef: record.providerRef,
      idempotencyKeyHash: record.idempotencyKeyHash,
      amountCents: record.amountCents,
      currency: record.currency,
      status: record.status,
      checkoutUrl: record.checkoutUrl,
    };
  }
}
