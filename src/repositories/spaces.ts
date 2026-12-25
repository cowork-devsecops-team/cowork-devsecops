import { dailySlots } from "../services/slots";

export interface Space {
  id: string;
  name: string;
  kind: "desk" | "meeting_room";
  capacity: number;
  hourlyRateCents: number;
  currency: string;
}

export interface Slot {
  startsAt: string;
  endsAt: string;
  available: boolean;
}

export interface SpacesRepository {
  list(): Promise<Space[]>;
  findById(id: string): Promise<Space | undefined>;
  availability(id: string, date: string): Promise<Slot[]>;
}

const spaces: Space[] = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Bureau Atlas", kind: "desk", capacity: 1, hourlyRateCents: 2500, currency: "MAD" },
  { id: "22222222-2222-4222-8222-222222222222", name: "Salle Medina", kind: "meeting_room", capacity: 6, hourlyRateCents: 8000, currency: "MAD" },
];

export class InMemorySpacesRepository implements SpacesRepository {
  async list(): Promise<Space[]> {
    return spaces.map((space) => ({ ...space }));
  }

  async findById(id: string): Promise<Space | undefined> {
    const space = spaces.find((item) => item.id === id);
    return space ? { ...space } : undefined;
  }

  async availability(id: string, date: string): Promise<Slot[]> {
    if (!spaces.some((space) => space.id === id)) return [];
    return dailySlots(date);
  }
}
