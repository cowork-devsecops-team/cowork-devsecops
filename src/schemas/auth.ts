import { z } from "zod";

const emailSchema = z
  .string({ error: "L'email doit être une chaîne de caractères" })
  .trim()
  .min(1, { error: "L'email est requis" })
  .max(254, { error: "L'email ne doit pas dépasser 254 caractères" })
  .toLowerCase()
  .pipe(z.email({ error: "Format d'email invalide" }));

export const registerSchema = z.strictObject({
  email: emailSchema,
  password: z
    .string({ error: "Le mot de passe doit être une chaîne de caractères" })
    .min(12, { error: "Le mot de passe doit contenir au moins 12 caractères" })
    .max(128, { error: "Le mot de passe ne doit pas dépasser 128 caractères" }),
  name: z
    .string({ error: "Le nom doit être une chaîne de caractères" })
    .trim()
    .max(100, { error: "Le nom ne doit pas dépasser 100 caractères" })
    .optional(),
});

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z
    .string({ error: "Le mot de passe doit être une chaîne de caractères" })
    .min(1, { error: "Le mot de passe est requis" })
    .max(128, { error: "Le mot de passe ne doit pas dépasser 128 caractères" }),
});