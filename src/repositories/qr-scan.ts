import type { Pool } from "pg";
import type { ScanStore } from "../services/qr";

/**
 * Erreur levée quand la réservation référencée par le QR n'existe pas en base.
 * Code PostgreSQL 23503 : foreign_key_violation sur booking_id.
 * Distincte d'un rejeu (rowCount === 0) pour permettre une réponse métier différenciée.
 */
export class BookingNotFoundError extends Error {
  constructor(bookingId: string) {
    super(`Reservation introuvable : ${bookingId}`);
    this.name = "BookingNotFoundError";
  }
}

/**
 * Implémentation PostgreSQL de ScanStore.
 *
 * La requête INSERT ... ON CONFLICT DO NOTHING RETURNING id garantit l'atomicité :
 *   - Première utilisation du jti → la ligne est insérée → rowCount === 1 → true.
 *   - Rejeu → contrainte UNIQUE(jti) déclenche le DO NOTHING → rowCount === 0 → false.
 *   - booking_id inexistant → PostgreSQL lève une foreign_key_violation (23503)
 *     → BookingNotFoundError remonte au handler de route.
 *   - Toute autre erreur DB → propagée telle quelle, jamais silenciée.
 *
 * Le Pool est injecté : il est créé une seule fois dans server.ts et partagé.
 * Ce repository ne crée pas de connexion lui-même.
 */
export class PgScanStore implements ScanStore {
  constructor(private readonly pool: Pool) {}

  async markUsed(jti: string, bookingId: string): Promise<boolean> {
    let result;
    try {
      result = await this.pool.query<{ id: string }>(
        `INSERT INTO qr_scans (jti, booking_id)
         VALUES ($1, $2)
         ON CONFLICT (jti) DO NOTHING
         RETURNING id`,
        [jti, bookingId],
      );
    } catch (err) {
      // 23503 : foreign_key_violation — booking_id introuvable dans bookings.
      // On lève une erreur métier identifiable, sans exposer le message SQL.
      if (
        err !== null &&
        typeof err === "object" &&
        "code" in err &&
        (err as { code: string }).code === "23503"
      ) {
        throw new BookingNotFoundError(bookingId);
      }
      // Toute autre erreur DB est propagée : le scan est refusé par le middleware.
      throw err;
    }

    // rowCount === 1 : insertion réussie, première utilisation du jeton.
    // rowCount === 0 : ON CONFLICT DO NOTHING, jeton déjà consommé (rejeu).
    return result.rowCount === 1;
  }
}
