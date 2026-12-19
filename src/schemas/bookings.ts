import { z } from "zod";
import { isBookableSlot } from "../services/slots";

export const bookingParams = z.object({ bookingId: z.uuid() }).strict();

/** Validation de la query string sur GET /bookings : aucun paramètre accepté. */
export const emptyBookingsQuery = z.object({}).strict();

export const createBookingBody = z.object({
  spaceId: z.uuid(),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
}).strict().refine(({ startsAt, endsAt }) => {
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  return isBookableSlot(start, end);
}, { message: "Un créneau d’une heure entière est requis" });
