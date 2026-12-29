import { z } from "zod";

// [SÉCURITÉ : validation stricte] Le client ne peut envoyer ni montant, ni devise, ni statut.
export const paymentParams = z.strictObject({ bookingId: z.uuid() });
export const paymentCreateBody = z.strictObject({});
export const idempotencyKey = z.string()
  .min(16)
  .max(128)
  .regex(/^[A-Za-z0-9._:-]+$/);

// [SÉCURITÉ : webhook fournisseur] Les champs d'état sont validés; les champs additionnels du
// paiement Hyperswitch sont tolérés et ne sont ni persistés ni journalisés.
export const hyperswitchWebhook = z.object({
  event_id: z.string().min(1).max(256),
  event_type: z.enum(["payment_succeeded", "payment_failed"]),
  content: z.object({
    object: z.object({
      payment_id: z.string().min(1).max(64),
      status: z.enum(["succeeded", "failed"]),
    }).passthrough(),
  }).passthrough(),
}).passthrough().refine(
  (event) => event.event_type === `payment_${event.content.object.status}`,
  { message: "Le type et le statut de l'événement ne correspondent pas" },
);
