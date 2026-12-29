import {
  adresseApi,
  messageErreur,
  type Creneau,
  type Espace,
  type JetonQr,
  type Paiement,
  type Reservation,
} from "./logique";
import { effacerJetons, enregistrerJetons, lireJetons, type Jetons } from "./stockage";

// Client de l'API CoWork, conforme a openapi.yaml (a la racine du depot).
// On ne journalise JAMAIS un mot de passe ni un jeton.

const DELAI_MS = 15_000;

let base: string | null = null;
function adresse(): string {
  base ??= adresseApi(process.env.EXPO_PUBLIC_API_URL, __DEV__);
  return base;
}

/** Adresse de l'API (sert a verifier l'adresse de la page de paiement en developpement). */
export const adresseDeLApi = () => adresse();

/** Message a afficher si l'adresse de l'API est mal configuree, sinon null. */
export function erreurConfiguration(): string | null {
  try {
    adresse();
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "Configuration invalide.";
  }
}

export class ErreurApi extends Error {
  constructor(public readonly statut: number) {
    super(messageErreur(statut));
  }
}

/** Levee quand la session ne peut plus etre renouvelee : retour a l'ecran de connexion. */
export class SessionExpiree extends ErreurApi {
  constructor() {
    super(401);
  }
}

interface Options {
  method?: "GET" | "POST";
  body?: string;
  entetes?: Record<string, string>;
}

async function appeler(chemin: string, init: Options = {}, jeton?: string): Promise<Response> {
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), DELAI_MS);
  try {
    return await fetch(`${adresse()}${chemin}`, {
      method: init.method ?? "GET",
      body: init.body,
      signal: controle.signal,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.entetes,
        ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
      },
    });
  } catch {
    throw new ErreurApi(0); // reseau coupe ou delai depasse
  } finally {
    clearTimeout(minuteur);
  }
}

async function lireJson<T>(reponse: Response): Promise<T> {
  if (!reponse.ok) throw new ErreurApi(reponse.status);
  return (await reponse.json()) as T;
}

/** Cree le compte (201), puis connecte directement l'utilisateur. */
export async function inscription(email: string, motDePasse: string, nom: string): Promise<void> {
  const reponse = await appeler("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: email.trim(), password: motDePasse, ...(nom.trim() ? { name: nom.trim() } : {}) }),
  });
  if (!reponse.ok) throw new ErreurApi(reponse.status);
  await connexion(email, motDePasse);
}

export async function connexion(email: string, motDePasse: string): Promise<void> {
  const reponse = await appeler("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: email.trim(), password: motDePasse }),
  });
  const jetons = await lireJson<Jetons>(reponse);
  if (!jetons.accessToken || !jetons.refreshToken) throw new ErreurApi(500);
  await enregistrerJetons(jetons);
}

/** Le jeton de renouvellement est a usage unique : on garde toujours le nouveau. */
async function renouveler(jetons: Jetons): Promise<Jetons> {
  const reponse = await appeler("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken: jetons.refreshToken }),
  });
  if (!reponse.ok) {
    await effacerJetons();
    throw new SessionExpiree();
  }
  const nouveaux = (await reponse.json()) as Jetons;
  await enregistrerJetons(nouveaux);
  return nouveaux;
}

/** Requete authentifiee : en cas de 401, un seul essai de renouvellement, puis deconnexion. */
async function appelerConnecte<T>(chemin: string, init: Options = {}): Promise<T> {
  let jetons = await lireJetons();
  if (!jetons) throw new SessionExpiree();
  let reponse = await appeler(chemin, init, jetons.accessToken);
  if (reponse.status === 401) {
    // Un 401 veut dire que la requete n'a pas ete traitee : on peut la renvoyer telle quelle.
    jetons = await renouveler(jetons);
    reponse = await appeler(chemin, init, jetons.accessToken);
  }
  return lireJson<T>(reponse);
}

const id = (valeur: string) => encodeURIComponent(valeur);

export const mesReservations = () => appelerConnecte<Reservation[]>("/bookings");

export const lireReservation = (reservationId: string) =>
  appelerConnecte<Reservation>(`/bookings/${id(reservationId)}`);

export const espaces = () => appelerConnecte<Espace[]>("/spaces");

/** date au format AAAA-MM-JJ */
export const disponibilites = (espaceId: string, date: string) =>
  appelerConnecte<Creneau[]>(`/spaces/${id(espaceId)}/availability?date=${encodeURIComponent(date)}`);

/**
 * Cree la reservation (statut pending). Aucun prix n'est envoye : c'est le serveur qui le calcule,
 * sinon un client modifie pourrait choisir son prix.
 */
export const creerReservation = (espaceId: string, creneau: Pick<Creneau, "startsAt" | "endsAt">) =>
  appelerConnecte<Reservation>("/bookings", {
    method: "POST",
    body: JSON.stringify({ spaceId: espaceId, startsAt: creneau.startsAt, endsAt: creneau.endsAt }),
  });

/**
 * Demande le paiement. Avec Stripe, le serveur repond status « pending » et l'adresse de la page
 * Stripe (checkoutUrl) ou le client tape sa carte de test. En paiement simule, « succeeded » directement.
 * La cle d'idempotence est tiree au hasard et renvoyee telle quelle en cas de nouvel essai :
 * le serveur renvoie alors la meme page de paiement et ne debite jamais deux fois.
 */
export const payer = (reservationId: string, cleIdempotence: string) =>
  appelerConnecte<Paiement>(`/bookings/${id(reservationId)}/payment`, {
    method: "POST",
    entetes: { "Idempotency-Key": cleIdempotence },
  });

export const qrDeLaReservation = (reservationId: string) =>
  appelerConnecte<JetonQr>(`/bookings/${id(reservationId)}/qr`);

export async function estConnecte(): Promise<boolean> {
  return (await lireJetons()) !== null;
}

export const deconnexion = effacerJetons;
