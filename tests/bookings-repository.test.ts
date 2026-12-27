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


describe("markPaid -- transition pending vers paid", () => {
  const startsAt = new Date("2026-12-15T09:00:00Z");
  const endsAt   = new Date("2026-12-15T10:00:00Z");

  async function createPendingBooking() {
    const [space] = await new InMemorySpacesRepository().list();
    const repo = new InMemoryBookingsRepository();
    const booking = await repo.create({ space, userId: "user-a", startsAt, endsAt });
    if (!booking) throw new Error("create() a echoue");
    return { repo, booking };
  }

  it("fait passer une reservation pending en paid", async () => {
    const { repo, booking } = await createPendingBooking();
    expect(booking.status).toBe("pending");
    const paid = await repo.markPaid(booking.id);
    expect(paid?.status).toBe("paid");
    expect(paid?.id).toBe(booking.id);
  });

  it("la reservation est bien paid apres markPaid (findById)", async () => {
    const { repo, booking } = await createPendingBooking();
    await repo.markPaid(booking.id);
    const fetched = await repo.findById(booking.id);
    expect(fetched?.status).toBe("paid");
  });

  it("retourne undefined si l'id est inconnu", async () => {
    const { repo } = await createPendingBooking();
    expect(await repo.markPaid("ffffffff-ffff-4fff-8fff-ffffffffffff")).toBeUndefined();
  });

  it("retourne undefined si la reservation est deja paid", async () => {
    const { repo, booking } = await createPendingBooking();
    await repo.markPaid(booking.id);
    expect(await repo.markPaid(booking.id)).toBeUndefined();
  });

  it("retourne undefined si la reservation est cancelled", async () => {
    const { repo, booking } = await createPendingBooking();
    await repo.cancel(booking.id);
    expect(await repo.markPaid(booking.id)).toBeUndefined();
  });

  it("ne modifie pas les autres champs lors du passage a paid", async () => {
    const { repo, booking } = await createPendingBooking();
    const paid = await repo.markPaid(booking.id);
    expect(paid).toMatchObject({
      id:         booking.id,
      spaceId:    booking.spaceId,
      userId:     booking.userId,
      startsAt:   booking.startsAt,
      endsAt:     booking.endsAt,
      priceCents: booking.priceCents,
      currency:   booking.currency,
      status:     "paid",
    });
  });
});
