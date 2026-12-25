/**
 * Validation stricte d'un bundle PEM de certificats (CA) pour le TLS PostgreSQL.
 *
 * Objectif : refuser au démarrage un fichier qui contient les marqueurs
 * -----BEGIN CERTIFICATE----- sans être un certificat X.509 valide.
 * Un bundle d'un ou plusieurs certificats valides est accepté ; un fichier
 * vide, sans bloc complet, au corps Base64 invalide, tronqué ou non parsable
 * est refusé. Aucun contenu de certificat n'est exposé par ce module.
 */

import { X509Certificate } from "node:crypto";

/** Motif d'un bloc CERTIFICATE complet (marqueurs inclus). */
const CERTIFICATE_BLOCK = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;

/** Tout marqueur BEGIN ou END CERTIFICATE, dans l'ordre d'apparition. */
const CERTIFICATE_MARKERS = /-----(?:BEGIN|END) CERTIFICATE-----/g;

/** Blocs CERTIFICATE complets extraits du contenu ; liste vide si aucun. */
export function pemCertificateBlocks(content: string): string[] {
  return content.match(CERTIFICATE_BLOCK) ?? [];
}

/**
 * Détecte un marqueur BEGIN/END CERTIFICATE non apparié : un BEGIN sans END
 * (bloc tronqué) ou un END sans BEGIN (marqueur orphelin) suffit à invalider
 * le bundle, même si des certificats valides précèdent.
 */
export function hasUnpairedCertificateMarkers(content: string): boolean {
  const markers = content.match(CERTIFICATE_MARKERS) ?? [];
  let open = 0;
  for (const marker of markers) {
    if (marker.startsWith("-----BEGIN")) {
      open += 1;
    } else {
      open -= 1;
      if (open < 0) return true;
    }
  }
  return open !== 0;
}

/**
 * Retourne true si le contenu contient au moins un bloc CERTIFICATE complet,
 * si aucun marqueur BEGIN/END n'est non apparié, et si chaque bloc est
 * réellement parsable en certificat X.509 valide.
 * Le parseur node:crypto (X509Certificate) décode la Base64 et la structure
 * DER : un corps invalide, tronqué ou non parsable fait échouer le bloc.
 */
export function isValidPemCertificateBundle(content: string): boolean {
  if (hasUnpairedCertificateMarkers(content)) return false;
  const blocks = pemCertificateBlocks(content);
  if (blocks.length === 0) return false;
  return blocks.every((block) => {
    try {
      new X509Certificate(block);
      return true;
    } catch {
      return false;
    }
  });
}
