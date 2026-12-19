import { InMemoryBookingsRepository } from "../src/repositories/bookings";
import { InMemorySpacesRepository } from "../src/repositories/spaces";
import { createBookingBody } from "../src/schemas/bookings";

describe("réservations en mémoire", () => {
  const startsAt = new Date("2026-12-15T09:00:00Z");
  const endsAt = new Date("2026-12-15T10:00:00Z");

  it("calcule le prix à partir du tarif de l’espace", async () => {
    const [space] = await new InMemorySpacesRepository().list();
    const repository = new InMemoryBookingsRepository();
    const booking = await repository.create({ space, userId: "test", startsAt, endsAt });
    expect(booking?.priceCents).toBe(space.hourlyRateCents);
    expect(booking?.status).toBe("pending");
    expect(await repository.findById(booking!.id)).toEqual(booking);
  });

  it("n’enregistre qu’une réservation pour deux créations simultanées", async () => {
    const [space] = await new InMemorySpacesRepository().list();
    const repository = new InMemoryBookingsRepository();
    const results = await Promise.all(["a", "b"].map((userId) =>
      repository.create({ space, userId, startsAt, endsAt })));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(results.filter((result) => result === undefined)).toHaveLength(1);
  });

  it("rejette un prix fourni dans la requête", () => {
    expect(createBookingBody.safeParse({
      spaceId: "11111111-1111-4111-8111-111111111111",
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      priceCents: 1,
    }).success).toBe(false);
  });

  it("rejette une durée différente d’une heure", () => {
    expect(createBookingBody.safeParse({
      spaceId: "11111111-1111-4111-8111-111111111111",
      startsAt: startsAt.toISOString(),
      endsAt: "2026-12-15T11:00:00Z",
    }).success).toBe(false);
  });
});
