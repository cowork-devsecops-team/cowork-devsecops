import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type { Space } from "./spaces";
import { computePriceCents } from "../services/pricing";
import { isBookableSlot } from "../services/slots";

export interface Booking {
  id: string;
  spaceId: string;
  userId: string;
  startsAt: string;
  endsAt: string;
  priceCents: number;
  currency: string;
  status: "pending" | "paid" | "cancelled";
}

export interface BookingDraft {
  space: Space;
  userId: string;
  startsAt: Date;
  endsAt: Date;
}

export interface BookingsRepository {
  create(draft: BookingDraft): Promise<Booking | undefined>;
  findById(id: string): Promise<Booking | undefined>;
  findByUserId(userId: string): Promise<Booking[]>;
  isReserved(spaceId: string, startsAt: Date, endsAt: Date): Promise<boolean>;
  cancel(id: string): Promise<Booking | undefined>;
  /** Fait passer une réservation de pending → paid. Retourne undefined si inexistante ou déjà payée/annulée. */
  markPaid(id: string): Promise<Booking | undefined>;
}

type BookingRow = {
  id: string;
  space_id: string;
  user_id: string;
  starts_at: string;
  ends_at: string;
  price_cents: number;
  currency: string;
  status: Booking["status"];
};

function toBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    spaceId: row.space_id,
    userId: row.user_id,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    priceCents: row.price_cents,
    currency: row.currency,
    status: row.status,
  };
}

// [SÉCURITÉ : persistance] Les données de réservation sont écrites avec des requêtes paramétrées.
export class SqliteBookingsRepository implements BookingsRepository {
  constructor(private readonly database: Database.Database) {}

  async create({ space, userId, startsAt, endsAt }: BookingDraft): Promise<Booking | undefined> {
    const start = startsAt.getTime();
    const end = endsAt.getTime();
    if (!isBookableSlot(start, end)) throw new Error("Créneau invalide");

    const transaction = this.database.transaction(() => {
      const overlap = this.database.prepare(
        `SELECT 1 FROM bookings
         WHERE space_id = ? AND status <> 'cancelled' AND starts_at < ? AND ends_at > ?
         LIMIT 1`,
      ).get(space.id, endsAt.toISOString(), startsAt.toISOString());
      if (overlap) return undefined;

      const booking: Booking = {
        id: randomUUID(),
        spaceId: space.id,
        userId,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        priceCents: computePriceCents(space.hourlyRateCents, startsAt, endsAt),
        currency: space.currency,
        status: "pending",
      };
      this.database.prepare(
        `INSERT INTO bookings
          (id, space_id, user_id, starts_at, ends_at, price_cents, currency, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        booking.id,
        booking.spaceId,
        booking.userId,
        booking.startsAt,
        booking.endsAt,
        booking.priceCents,
        booking.currency,
        booking.status,
      );
      return booking;
    });

    return transaction();
  }

  async findById(id: string): Promise<Booking | undefined> {
    const row = this.database.prepare(
      `SELECT id, space_id, user_id, starts_at, ends_at, price_cents, currency, status
       FROM bookings WHERE id = ?`,
    ).get(id) as BookingRow | undefined;
    return row ? toBooking(row) : undefined;
  }

  async findByUserId(userId: string): Promise<Booking[]> {
    const rows = this.database.prepare(
      `SELECT id, space_id, user_id, starts_at, ends_at, price_cents, currency, status
       FROM bookings WHERE user_id = ? ORDER BY starts_at DESC`,
    ).all(userId) as BookingRow[];
    return rows.map(toBooking);
  }

  async isReserved(spaceId: string, startsAt: Date, endsAt: Date): Promise<boolean> {
    if (!isBookableSlot(startsAt.getTime(), endsAt.getTime())) throw new Error("Créneau invalide");
    return Boolean(this.database.prepare(
      `SELECT 1 FROM bookings
       WHERE space_id = ? AND status <> 'cancelled' AND starts_at < ? AND ends_at > ?
       LIMIT 1`,
    ).get(spaceId, endsAt.toISOString(), startsAt.toISOString()));
  }

  async cancel(id: string): Promise<Booking | undefined> {
    this.database.prepare(
      "UPDATE bookings SET status = 'cancelled' WHERE id = ? AND status = 'pending'",
    ).run(id);
    return this.findById(id);
  }

  async markPaid(id: string): Promise<Booking | undefined> {
    const transaction = this.database.transaction((): Booking | undefined => {
      const row = this.database.prepare(
        "SELECT id, space_id, user_id, starts_at, ends_at, price_cents, currency, status FROM bookings WHERE id = ?",
      ).get(id) as BookingRow | undefined;
      if (!row || row.status !== "pending") return undefined;
      this.database.prepare("UPDATE bookings SET status = 'paid' WHERE id = ? AND status = 'pending'").run(id);
      return { ...toBooking(row), status: "paid" };
    });
    return transaction();
  }
}

export class InMemoryBookingsRepository implements BookingsRepository {
  private readonly bookings = new Map<string, Booking>();

  async create({ space, userId, startsAt, endsAt }: BookingDraft): Promise<Booking | undefined> {
    const start = startsAt.getTime();
    const end = endsAt.getTime();
    if (!isBookableSlot(start, end)) {
      throw new Error("Créneau invalide");
    }

    if (this.overlaps(space.id, start, end)) return undefined;

    const booking: Booking = {
      id: randomUUID(),
      spaceId: space.id,
      userId,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      priceCents: computePriceCents(space.hourlyRateCents, startsAt, endsAt),
      currency: space.currency,
      status: "pending",
    };
    this.bookings.set(booking.id, booking);
    return { ...booking };
  }

  private overlaps(spaceId: string, start: number, end: number): boolean {
    return Array.from(this.bookings.values()).some((booking) =>
      booking.spaceId === spaceId && booking.status !== "cancelled"
      && Date.parse(booking.startsAt) < end && Date.parse(booking.endsAt) > start);
  }

  async isReserved(spaceId: string, startsAt: Date, endsAt: Date): Promise<boolean> {
    const start = startsAt.getTime();
    const end = endsAt.getTime();
    if (!isBookableSlot(start, end)) throw new Error("Créneau invalide");
    return this.overlaps(spaceId, start, end);
  }

  async cancel(id: string): Promise<Booking | undefined> {
    const booking = this.bookings.get(id);
    if (!booking) return undefined;
    const cancelled: Booking = { ...booking, status: "cancelled" };
    this.bookings.set(id, cancelled);
    return { ...cancelled };
  }

  async findById(id: string): Promise<Booking | undefined> {
    const booking = this.bookings.get(id);
    return booking ? { ...booking } : undefined;
  }

  async findByUserId(userId: string): Promise<Booking[]> {
    return Array.from(this.bookings.values())
      .filter((booking) => booking.userId === userId)
      .map((booking) => ({ ...booking }));
  }

  async markPaid(id: string): Promise<Booking | undefined> {
    const booking = this.bookings.get(id);
    if (!booking || booking.status !== "pending") return undefined;
    const paid: Booking = { ...booking, status: "paid" };
    this.bookings.set(id, paid);
    return { ...paid };
  }
}
