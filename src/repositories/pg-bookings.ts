import type { Pool } from "pg";
import { isBookableSlot } from "../services/slots";
import type { Booking, BookingDraft, BookingsRepository } from "./bookings";

interface BookingRow {
  id: string;
  space_id: string;
  user_id: string;
  starts_at: Date;
  ends_at: Date;
  total_cents: number;
  status: Booking["status"];
}

class NoAvailabilityError extends Error {}

function mapBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    spaceId: row.space_id,
    userId: row.user_id,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at.toISOString(),
    priceCents: row.total_cents,
    currency: "MAD",
    status: row.status,
  };
}

function hasPgCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error
    && (error as { code: unknown }).code === code;
}

export class PgBookingsRepository implements BookingsRepository {
  constructor(private readonly pool: Pool) {}

  async create({ space, userId, startsAt, endsAt }: BookingDraft): Promise<Booking | undefined> {
    if (!isBookableSlot(startsAt.getTime(), endsAt.getTime())) {
      throw new Error("Créneau invalide");
    }

    const client = await this.pool.connect();
    let clientReleased = false;
    try {
      // Une seule reprise : la victime d'un deadlock (40P01) ou d'une
      // sérialisation (40001) rejoue la transaction sur un état commité.
      for (let attempt = 0; ; attempt++) {
        let transactionOpen = false;
        try {
          await client.query("BEGIN");
          transactionOpen = true;

          // Sérialise TOUTES les créations concurrentes du même espace,
          // y compris les créneaux partiellement chevauchants (clés de slot
          // différentes mais intervalles qui se recouvrent). Verrou
          // consultatif de transaction : libéré automatiquement à COMMIT ou
          // ROLLBACK. Pris AVANT le FOR SHARE pour garantir un ordre de
          // verrous identique partout. Compromis : deux slots disjoints du
          // même espace se sérialisent aussi — acceptable car la création
          // de réservation est peu fréquente et reste parallèle entre espaces.
          await client.query(
            "SELECT pg_advisory_xact_lock(hashtext($1)::bigint)",
            [space.id],
          );

          // Lock the covering availability row until commit so it cannot disappear
          // between validation and reservation creation.
          const availability = await client.query<{ id: string }>(
            `SELECT id
             FROM availabilities
             WHERE space_id = $1::uuid
               AND starts_at <= $2
               AND ends_at >= $3
             FOR SHARE`,
            [space.id, startsAt, endsAt],
          );
          if (availability.rowCount === 0) {
            throw new NoAvailabilityError();
          }

          // Read the canonical hourly price from spaces inside the INSERT; the
          // draft's display fields are never trusted for the persisted amount.
          const result = await client.query<BookingRow>(
            `INSERT INTO bookings (space_id, user_id, starts_at, ends_at, total_cents)
             SELECT s.id, $2::uuid, $3, $4,
                    (s.price_per_hour_cents *
                     CEIL(EXTRACT(EPOCH FROM ($4::timestamptz - $3::timestamptz)) / 3600.0))::int
             FROM spaces AS s
             WHERE s.id = $1::uuid
             RETURNING id, space_id, user_id, starts_at, ends_at, total_cents, status`,
            [space.id, userId, startsAt, endsAt],
          );
          await client.query("COMMIT");
          transactionOpen = false;
          return result.rows[0] ? mapBooking(result.rows[0]) : undefined;
        } catch (error) {
          if (transactionOpen) {
            try {
              await client.query("ROLLBACK");
              transactionOpen = false;
            } catch (rollbackError) {
              const releaseError = rollbackError instanceof Error
                ? rollbackError
                : new Error("Échec du rollback PostgreSQL", { cause: rollbackError });
              clientReleased = true;
              try {
                client.release(releaseError);
              } catch (releaseFailure) {
                throw new AggregateError(
                  [error, rollbackError, releaseFailure],
                  "Échec du rollback et de l'invalidation du client PostgreSQL",
                  { cause: releaseFailure },
                );
              }
              throw new AggregateError(
                [error, rollbackError],
                "Échec du rollback de réservation",
                { cause: rollbackError },
              );
            }
          }
          if (error instanceof NoAvailabilityError || hasPgCode(error, "23P01")) return undefined;
          if ((hasPgCode(error, "40P01") || hasPgCode(error, "40001")) && attempt === 0) continue;
          throw error;
        }
      }
    } finally {
      if (!clientReleased) client.release();
    }
  }

  async findById(id: string): Promise<Booking | undefined> {
    const result = await this.pool.query<BookingRow>(
      `SELECT id, space_id, user_id, starts_at, ends_at, total_cents, status
       FROM bookings
       WHERE id = $1::uuid`,
      [id],
    );
    const row = result.rows[0];
    return row ? mapBooking(row) : undefined;
  }

  async findByUserId(userId: string): Promise<Booking[]> {
    const result = await this.pool.query<BookingRow>(
      `SELECT id, space_id, user_id, starts_at, ends_at, total_cents, status
       FROM bookings
       WHERE user_id = $1::uuid
       ORDER BY created_at, id`,
      [userId],
    );
    return result.rows.map(mapBooking);
  }

  async isReserved(spaceId: string, startsAt: Date, endsAt: Date): Promise<boolean> {
    if (!isBookableSlot(startsAt.getTime(), endsAt.getTime())) {
      throw new Error("Créneau invalide");
    }
    const result = await this.pool.query<{ reserved: boolean }>(
      `SELECT EXISTS (
         SELECT 1
         FROM bookings
         WHERE space_id = $1::uuid
           AND status <> 'cancelled'
           AND starts_at < $3
           AND ends_at > $2
       ) AS reserved`,
      [spaceId, startsAt, endsAt],
    );
    const row = result.rows[0];
    if (!row) throw new Error("Résultat PostgreSQL de disponibilité absent");
    return row.reserved;
  }

  async cancel(id: string): Promise<Booking | undefined> {
    const result = await this.pool.query<BookingRow>(
      `UPDATE bookings
       SET status = 'cancelled'
       WHERE id = $1::uuid
       RETURNING id, space_id, user_id, starts_at, ends_at, total_cents, status`,
      [id],
    );
    const row = result.rows[0];
    return row ? mapBooking(row) : undefined;
  }

  async markPaid(id: string): Promise<Booking | undefined> {
    const result = await this.pool.query<BookingRow>(
      `UPDATE bookings
       SET status = 'paid'
       WHERE id = $1::uuid
         AND status = 'pending'
       RETURNING id, space_id, user_id, starts_at, ends_at, total_cents, status`,
      [id],
    );
    const row = result.rows[0];
    return row ? mapBooking(row) : undefined;
  }
}
