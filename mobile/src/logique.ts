// Logique pure de l'application mobile (aucun import React Native) :
// testee par tests/mobile-logique.test.ts a la racine du projet.

export type StatutReservation = "pending" | "paid" | "cancelled";

export interface Reservation {
  id: string;
  spaceId: string;
  startsAt: string;
  endsAt: string;
  priceCents: number;
  currency: string;
  status: StatutReservation;
}

export type TypeEspace = "desk" | "meeting_room";

export interface Espace {
  id: string;
  name: string;
  kind: TypeEspace;
  capacity: number;
  hourlyRateCents: number;
  currency: string;
}

export interface Creneau {
  startsAt: string;
  endsAt: string;
  available: boolean;
}

export interface Paiement {
  id: string;
  bookingId: string;
  amountCents: number;
  /** pending : le client doit payer sur la page Stripe (checkoutUrl). succeeded : paiement simule accepte. */
  status: "pending" | "succeeded" | "failed";
  checkoutUrl?: string;
}

export interface JetonQr {
  token: string;
  validFrom: string;
  validUntil: string;
}

/**
 * Verifie l'adresse de l'API. Hors developpement, HTTPS est obligatoire :
 * en HTTP, le mot de passe et les jetons circuleraient en clair sur le reseau.
 */
export function adresseApi(valeur: string | undefined, developpement: boolean): string {
  const url = (valeur ?? "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^\s/]+/i.test(url)) {
    throw new Error("EXPO_PUBLIC_API_URL est absente ou invalide (voir mobile/.env.example).");
  }
  if (!developpement && !url.toLowerCase().startsWith("https://")) {
    throw new Error("En production, l'API doit etre en HTTPS.");
  }
  return url;
}

/** Decoupe une adresse web en protocole, hote et port (sans l'objet URL, incomplet dans React Native). */
function origine(url: string): { protocole: string; hote: string; port: string } | null {
  const m = /^(https?):\/\/([^/?#]*)/i.exec(url.trim());
  if (!m) return null;
  const protocole = m[1].toLowerCase();
  const autorite = m[2];
  const deuxPoints = autorite.indexOf(":");
  const hote = (deuxPoints === -1 ? autorite : autorite.slice(0, deuxPoints)).toLowerCase();
  const port = deuxPoints === -1 ? (protocole === "https" ? "443" : "80") : autorite.slice(deuxPoints + 1);
  // Refuse « user@hote », les caracteres bizarres et les ports invalides.
  if (!/^[a-z0-9.-]+$/.test(hote) || !/^\d{1,5}$/.test(port)) return null;
  return { protocole, hote, port };
}

export const HOTE_STRIPE = "checkout.stripe.com";

/**
 * La page de paiement vient de la reponse du serveur : on verifie ou elle mene avant de l'ouvrir.
 * En production, seulement la page Stripe en HTTPS. En developpement, aussi le simulateur
 * (meme adresse que l'API). Une reponse modifiee ne peut donc pas envoyer vers une fausse page.
 */
export function urlPaiementAutorisee(url: string, api: string, developpement: boolean): boolean {
  const cible = origine(url);
  if (!cible) return false;
  if (cible.protocole === "https" && cible.hote === HOTE_STRIPE && cible.port === "443") return true;
  if (!developpement) return false;
  const serveur = origine(api);
  return (
    serveur !== null &&
    cible.protocole === serveur.protocole &&
    cible.hote === serveur.hote &&
    cible.port === serveur.port
  );
}

export function emailValide(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MOIS = ["janv.", "fevr.", "mars", "avr.", "mai", "juin", "juil.", "aout", "sept.", "oct.", "nov.", "dec."];
const deuxChiffres = (n: number) => String(n).padStart(2, "0");

/** Meme regle que l'API (RegisterRequest) : de 12 a 128 caracteres. */
export const MOT_DE_PASSE_MIN = 12;
export const MOT_DE_PASSE_MAX = 128;

export function motDePasseValide(motDePasse: string): boolean {
  return motDePasse.length >= MOT_DE_PASSE_MIN && motDePasse.length <= MOT_DE_PASSE_MAX;
}

export function libelleEspace(kind: string): string {
  if (kind === "desk") return "Poste de travail";
  if (kind === "meeting_room") return "Salle de reunion";
  return "Espace";
}

/** Date du telephone au format AAAA-MM-JJ (parametre date de /spaces/{id}/availability). */
export function dateLocale(d: Date): string {
  return `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`;
}

/** Les jours proposes pour reserver : aujourd'hui et les jours suivants. */
export function joursProposes(depuis: Date, nombre = 7): { date: string; libelle: string }[] {
  return Array.from({ length: nombre }, (_, i) => {
    const jour = new Date(depuis.getFullYear(), depuis.getMonth(), depuis.getDate() + i);
    const libelle =
      i === 0 ? "Aujourd'hui" : i === 1 ? "Demain" : `${JOURS[jour.getDay()]} ${jour.getDate()} ${MOIS[jour.getMonth()]}`;
    return { date: dateLocale(jour), libelle };
  });
}

/** Creneaux qu'on peut encore choisir : libres, pas commences, du plus tot au plus tard. */
export function creneauxReservables(creneaux: Creneau[], maintenant: Date): Creneau[] {
  return creneaux
    .filter((c) => c.available && new Date(c.startsAt).getTime() > maintenant.getTime())
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
}

/** On ne propose de payer qu'une reservation en attente (le serveur verifie aussi : 409 sinon). */
export function peutPayer(reservation: Pick<Reservation, "status">): boolean {
  return reservation.status === "pending";
}

const LIBELLES: Record<StatutReservation, string> = {
  pending: "En attente de paiement",
  paid: "Payee",
  cancelled: "Annulee",
};

export function libelleStatut(statut: string): string {
  return LIBELLES[statut as StatutReservation] ?? "Statut inconnu";
}

/** Le QR n'existe que pour une reservation payee (sinon l'API repond 402). */
export function qrDisponible(reservation: Pick<Reservation, "status">): boolean {
  return reservation.status === "paid";
}

const heure = (d: Date) => `${deuxChiffres(d.getHours())}:${deuxChiffres(d.getMinutes())}`;

/** « lun. 15 dec. · 09:00 - 10:00 », a l'heure du telephone. */
export function formaterCreneau(debutIso: string, finIso: string): string {
  const debut = new Date(debutIso);
  const fin = new Date(finIso);
  if (Number.isNaN(debut.getTime()) || Number.isNaN(fin.getTime())) return "Creneau inconnu";
  return `${JOURS[debut.getDay()]} ${debut.getDate()} ${MOIS[debut.getMonth()]} · ${heure(debut)} - ${heure(fin)}`;
}

export function formaterPrix(centimes: number, devise: string): string {
  if (!Number.isFinite(centimes)) return "";
  return `${(centimes / 100).toFixed(2).replace(".", ",")} ${devise}`;
}

export type EtatQr = "pas_encore_valide" | "valide" | "expire";

/** Meme regle que le serveur : le QR ne sert que pendant le creneau reserve. */
export function etatQr(jeton: Pick<JetonQr, "validFrom" | "validUntil">, maintenant: Date): EtatQr {
  const t = maintenant.getTime();
  if (t < new Date(jeton.validFrom).getTime()) return "pas_encore_valide";
  if (t > new Date(jeton.validUntil).getTime()) return "expire";
  return "valide";
}

/**
 * Message a montrer pour un code HTTP : simple, et sans detail technique venant du serveur.
 */
export function messageErreur(statut: number): string {
  if (statut === 0) return "Serveur injoignable. Verifie ta connexion.";
  if (statut === 400 || statut === 422) return "Donnees invalides.";
  if (statut === 401) return "Identifiants incorrects ou session expiree.";
  if (statut === 402) return "Paiement non confirme : le QR code n'est pas encore disponible.";
  if (statut === 403) return "Acces refuse.";
  if (statut === 404) return "Introuvable.";
  if (statut === 409) return "Conflit : deja pris ou deja fait.";
  if (statut === 429) return "Trop de tentatives. Reessaie dans une minute.";
  if (statut >= 500) return "Le serveur a un probleme. Reessaie plus tard.";
  return "Une erreur est survenue.";
}
