import { Router } from "express";
import { InMemoryBookingsRepository, type BookingsRepository } from "../repositories/bookings";
import { AppError } from "../middleware/errors";
import { InMemorySpacesRepository, type SpacesRepository, type Space } from "../repositories/spaces";
import { availabilityQuery, emptySpaceParams, emptySpaceQuery, spaceParams } from "../schemas/spaces";

function publicSpace(space: Space): Space {
  const { id, name, kind, capacity, hourlyRateCents, currency } = space;
  return { id, name, kind, capacity, hourlyRateCents, currency };
}

export function createSpacesRouter(
  repository: SpacesRepository = new InMemorySpacesRepository(),
  bookings: BookingsRepository = new InMemoryBookingsRepository(),
) {
  const router = Router();

  router.get("/", async (req, res) => {
    emptySpaceParams.parse(req.params);
    emptySpaceQuery.parse(req.query);
    res.json((await repository.list()).map(publicSpace));
  });

  router.get("/:spaceId/availability", async (req, res) => {
    const { spaceId } = spaceParams.parse(req.params);
    const { date } = availabilityQuery.parse(req.query);
    if (!(await repository.findById(spaceId))) {
      throw new AppError(404, "not_found", "Ressource introuvable");
    }
    const slots = await repository.availability(spaceId, date);
    const availability = await Promise.all(slots.map(async ({ startsAt, endsAt, available }) => ({
      startsAt,
      endsAt,
      available: available && !(await bookings.isReserved(spaceId, new Date(startsAt), new Date(endsAt))),
    })));
    res.json(availability);
  });

  return router;
}
