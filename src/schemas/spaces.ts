import { z } from "zod";

export const emptySpaceParams = z.object({}).strict();
export const emptySpaceQuery = z.object({}).strict();
export const spaceParams = z.object({ spaceId: z.uuid() }).strict();
export const availabilityQuery = z.object({ date: z.iso.date() }).strict();
