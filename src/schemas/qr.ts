import { z } from "zod";

/** Body de POST /qr/verify : uniquement le token signe, aucun champ additionnel. */
export const verifyQrBody = z.object({ token: z.string().min(1) }).strict();
