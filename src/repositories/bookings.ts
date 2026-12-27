import { randomUUID } from "node:crypto";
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
