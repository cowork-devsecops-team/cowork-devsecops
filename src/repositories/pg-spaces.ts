import type { Pool } from "pg";
import { dailySlots } from "../services/slots";
import type { Slot, Space, SpacesRepository } from "./spaces";

interface SpaceRow {
  id: string;
  name: string;
  capacity: number;
  price_per_hour_cents: number;
}

interface AvailabilityRow {
  starts_at: Date;
  ends_at: Date;
}

function mapSpace(row: SpaceRow): Space {
  // The SQL schema has no kind or currency columns; preserve the API model's
  // established conventions without changing the Role C schema.
  return {
    id: row.id,
    name: row.name,
    kind: row.capacity === 1 ? "desk" : "meeting_room",
    capacity: row.capacity,
    hourlyRateCents: row.price_per_hour_cents,
    currency: "MAD",
  };
}

export class PgSpacesRepository implements SpacesRepository {
  constructor(private readonly pool: Pool) {}

  async list(): Promise<Space[]> {
    const result = await this.pool.query<SpaceRow>(
      `SELECT id, name, capacity, price_per_hour_cents
       FROM spaces
       ORDER BY name, id`,
    );
    return result.rows.map(mapSpace);
  }

  async findById(id: string): Promise<Space | undefined> {
    const result = await this.pool.query<SpaceRow>(
      `SELECT id, name, capacity, price_per_hour_cents
       FROM spaces
       WHERE id = $1::uuid`,
      [id],
    );
    const row = result.rows[0];
    return row ? mapSpace(row) : undefined;
  }

  async availability(id: string, date: string): Promise<Slot[]> {
    const dayStart = new Date(`${date}T00:00:00.000Z`);
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    const result = await this.pool.query<AvailabilityRow>(
      `SELECT starts_at, ends_at
       FROM availabilities
       WHERE space_id = $1::uuid
         AND starts_at < $2
         AND ends_at > $3
       ORDER BY starts_at`,
      [id, dayEnd, dayStart],
    );
    const ranges = result.rows.map(({ starts_at, ends_at }) => ({
      start: starts_at.getTime(),
      end: ends_at.getTime(),
    }));

    return dailySlots(date).filter(({ startsAt, endsAt }) => {
      const start = Date.parse(startsAt);
      const end = Date.parse(endsAt);
      return ranges.some((range) => range.start <= start && range.end >= end);
    });
  }
}
