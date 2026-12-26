import type Database from "better-sqlite3";
import { randomUUID } from "node:crypto";

export type PaymentStatus = "pending" | "succeeded" | "failed";

export interface PaymentRecord {
  id: string;
  bookingId: string;
  userId: string;
  providerPaymentId: string;
  amountCents: number;
  currency: string;
  status: PaymentStatus;
  checkoutUrl: string | null;
}

export interface PaymentDraft {
  bookingId: string;
  userId: string;
  idempotencyKeyHash: string;
  amountCents: number;
  currency: string;
}

type PaymentRow = {
  id: string;
  booking_id: string;
  user_id: string;
  provider_payment_id: string;
  amount_cents: number;
  currency: string;
  status: PaymentStatus;
  checkout_url: string | null;
};

export type WebhookResult = "applied" | "duplicate" | "invalid_transition" | "not_found";

function toPayment(row: PaymentRow): PaymentRecord {
  return {
    id: row.id,
    bookingId: row.booking_id,
    userId: row.user_id,
    providerPaymentId: row.provider_payment_id,
    amountCents: row.amount_cents,
    currency: row.currency,
    status: row.status,
    checkoutUrl: row.checkout_url,
  };
}

// [SÉCURITÉ : idempotence] Les clés brutes ne sont jamais persistées ni renvoyées.
export class SqlitePaymentsRepository {
  constructor(private readonly database: Database.Database) {}

  reserve(draft: PaymentDraft): { payment: PaymentRecord; conflict: boolean } {
    const transaction = this.database.transaction(() => {
      const byKey = this.database.prepare(
        `SELECT id, booking_id, user_id, provider_payment_id, amount_cents, currency, status, checkout_url
         FROM payments WHERE idempotency_key_hash = ?`,
      ).get(draft.idempotencyKeyHash) as PaymentRow | undefined;

      if (byKey) {
        const sameRequest =
          byKey.booking_id === draft.bookingId &&
          byKey.user_id === draft.userId &&
          byKey.amount_cents === draft.amountCents &&
          byKey.currency === draft.currency;
        return { payment: toPayment(byKey), conflict: !sameRequest };
      }

      const active = this.database.prepare(
        `SELECT id, booking_id, user_id, provider_payment_id, amount_cents, currency, status, checkout_url
         FROM payments WHERE booking_id = ? AND status = 'pending'`,
      ).get(draft.bookingId) as PaymentRow | undefined;
      if (active) return { payment: toPayment(active), conflict: false };

      const now = new Date().toISOString();
      const id = randomUUID();
      const providerPaymentId = id.replaceAll("-", "");
      this.database.prepare(
        `INSERT INTO payments
          (id, booking_id, user_id, idempotency_key_hash, provider_payment_id,
           amount_cents, currency, status, checkout_url, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?, ?)`,
      ).run(
        id,
        draft.bookingId,
        draft.userId,
        draft.idempotencyKeyHash,
        providerPaymentId,
        draft.amountCents,
        draft.currency,
        now,
        now,
      );

      const row = this.database.prepare(
        `SELECT id, booking_id, user_id, provider_payment_id, amount_cents, currency, status, checkout_url
         FROM payments WHERE id = ?`,
      ).get(id) as PaymentRow;
      return { payment: toPayment(row), conflict: false };
    });

    return transaction();
  }

  setCheckoutUrl(paymentId: string, checkoutUrl: string): PaymentRecord | undefined {
    const existing = this.database.prepare(
      `SELECT id, booking_id, user_id, provider_payment_id, amount_cents, currency, status, checkout_url
       FROM payments WHERE id = ?`,
    ).get(paymentId) as PaymentRow | undefined;
    if (!existing || existing.status !== "pending") return undefined;
    if (existing.checkout_url && existing.checkout_url !== checkoutUrl) return undefined;

    this.database.prepare(
      "UPDATE payments SET checkout_url = ?, updated_at = ? WHERE id = ? AND status = 'pending'",
    ).run(checkoutUrl, new Date().toISOString(), paymentId);
    const updated = this.database.prepare(
      `SELECT id, booking_id, user_id, provider_payment_id, amount_cents, currency, status, checkout_url
       FROM payments WHERE id = ?`,
    ).get(paymentId) as PaymentRow | undefined;
    return updated ? toPayment(updated) : undefined;
  }

  findById(id: string): PaymentRecord | undefined {
    const row = this.database.prepare(
      `SELECT id, booking_id, user_id, provider_payment_id, amount_cents, currency, status, checkout_url
       FROM payments WHERE id = ?`,
    ).get(id) as PaymentRow | undefined;
    return row ? toPayment(row) : undefined;
  }

  findLatestByBookingId(bookingId: string): PaymentRecord | undefined {
    const row = this.database.prepare(
      `SELECT id, booking_id, user_id, provider_payment_id, amount_cents, currency, status, checkout_url
       FROM payments WHERE booking_id = ? ORDER BY created_at DESC, id DESC LIMIT 1`,
    ).get(bookingId) as PaymentRow | undefined;
    return row ? toPayment(row) : undefined;
  }

  // [SÉCURITÉ : transitions et rejeu] L'événement, l'état du paiement et celui de la réservation
  // sont mis à jour dans une seule transaction SQLite.
  applyWebhook(eventId: string, providerPaymentId: string, nextStatus: Exclude<PaymentStatus, "pending">): WebhookResult {
    const transaction = this.database.transaction((): WebhookResult => {
      const priorEvent = this.database.prepare(
        "SELECT event_id FROM payment_webhook_events WHERE event_id = ?",
      ).get(eventId);
      if (priorEvent) return "duplicate";

      const row = this.database.prepare(
        `SELECT id, booking_id, user_id, provider_payment_id, amount_cents, currency, status, checkout_url
         FROM payments WHERE provider_payment_id = ?`,
      ).get(providerPaymentId) as PaymentRow | undefined;
      if (!row) return "not_found";

      if (row.status !== "pending") {
        if (row.status !== nextStatus) return "invalid_transition";
        this.database.prepare(
          "INSERT INTO payment_webhook_events (event_id, provider_payment_id, received_at) VALUES (?, ?, ?)",
        ).run(eventId, providerPaymentId, new Date().toISOString());
        return "duplicate";
      }

      if (nextStatus === "succeeded") {
        const booking = this.database.prepare(
          "SELECT status FROM bookings WHERE id = ?",
        ).get(row.booking_id) as { status: string } | undefined;
        if (!booking || (booking.status !== "pending" && booking.status !== "paid")) return "invalid_transition";
        if (booking.status === "pending") {
          this.database.prepare(
            "UPDATE bookings SET status = 'paid' WHERE id = ? AND status = 'pending'",
          ).run(row.booking_id);
        }
      }

      const updated = this.database.prepare(
        "UPDATE payments SET status = ?, updated_at = ? WHERE id = ? AND status = 'pending'",
      ).run(nextStatus, new Date().toISOString(), row.id);
      if (updated.changes !== 1) return "invalid_transition";

      this.database.prepare(
        "INSERT INTO payment_webhook_events (event_id, provider_payment_id, received_at) VALUES (?, ?, ?)",
      ).run(eventId, providerPaymentId, new Date().toISOString());
      return "applied";
    });

    return transaction();
  }
}
