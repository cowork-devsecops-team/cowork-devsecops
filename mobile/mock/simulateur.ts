import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

// Simulateur de l'API CoWork, pour tester l'application mobile SANS le vrai serveur.
// Il suit le contrat openapi.yaml et garde tout en memoire : tout est perdu a l'arret.
// Ce n'est PAS le backend (pas de base de donnees, pas de vrai paiement) : c'est un outil de test.
// Lancement : `npm run mock` dans mobile/ (Node 22.18+ execute directement ce fichier TypeScript).

type Statut = "pending" | "paid" | "cancelled";

interface Utilisateur {
  id: string;
  email: string;
  name?: string;
  sel: Buffer;
  empreinte: Buffer;
}

export interface Espace {
  id: string;
  name: string;
  kind: "desk" | "meeting_room";
  capacity: number;
  hourlyRateCents: number;
  currency: string;
}

interface Reservation {
  id: string;
  spaceId: string;
  userId: string;
  startsAt: string;
  endsAt: string;
  priceCents: number;
  currency: string;
  status: Statut;
}

interface Paiement {
  id: string;
  bookingId: string;
  amountCents: number;
  status: "pending" | "succeeded" | "failed";
  checkoutUrl?: string;
}

export const ESPACES: Espace[] = [
  { id: "3f1c2a8e-5b7d-4c1a-9e2f-1a2b3c4d5e01", name: "Poste Atlas", kind: "desk", capacity: 1, hourlyRateCents: 3000, currency: "MAD" },
  { id: "3f1c2a8e-5b7d-4c1a-9e2f-1a2b3c4d5e02", name: "Poste Menara", kind: "desk", capacity: 1, hourlyRateCents: 3500, currency: "MAD" },
  { id: "3f1c2a8e-5b7d-4c1a-9e2f-1a2b3c4d5e03", name: "Salle Majorelle", kind: "meeting_room", capacity: 4, hourlyRateCents: 12000, currency: "MAD" },
  { id: "3f1c2a8e-5b7d-4c1a-9e2f-1a2b3c4d5e04", name: "Salle Koutoubia", kind: "meeting_room", capacity: 8, hourlyRateCents: 20000, currency: "MAD" },
];

// Comme le contrat de B : creneaux d'une heure, a une heure UTC entiere, entre 09:00 et 17:00 UTC.
const PREMIERE_HEURE = 9;
const DERNIERE_HEURE = 16; // dernier creneau : 16:00 - 17:00 UTC
const DUREE_ACCES_S = 15 * 60;
const TAILLE_MAX_CORPS = 10 * 1024;
const UUID = "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})";
const ROUTE_DISPO = new RegExp(`^/spaces/${UUID}/availability$`);
const ROUTE_RESERVATION = new RegExp(`^/bookings/${UUID}$`);
const ROUTE_PAIEMENT = new RegExp(`^/bookings/${UUID}/payment$`);
const ROUTE_QR = new RegExp(`^/bookings/${UUID}/qr$`);
const ROUTE_PAGE = /^\/paiement-test\/([\w-]{20,64})$/;
const ROUTE_PAGE_ACTION = /^\/paiement-test\/([\w-]{20,64})\/(reussi|refuse)$/;
/** En-tete Host attendu : nom ou adresse IP, et port facultatif. */
function hoteValide(hote: string): boolean {
  const [nom, port, ...reste] = hote.split(":");
  return reste.length === 0 && /^[a-z0-9.-]{1,253}$/i.test(nom) && (port === undefined || /^\d{1,5}$/.test(port));
}

export interface Options {
  /** Delai avant que le « webhook » du fournisseur de paiement confirme la reservation. */
  delaiConfirmationMs?: number;
  /**
   * stripe (par defaut) : comme Stripe Checkout, le serveur renvoie l'adresse d'une page de paiement.
   * simule : le paiement est accepte tout de suite, sans page.
   */
  modePaiement?: "stripe" | "simule";
  journal?: (ligne: string) => void;
}

class ErreurHttp extends Error {
  statut: number;
  code: string;
  constructor(statut: number, code: string, message: string) {
    super(message);
    this.statut = statut;
    this.code = code;
  }
}

const base64url = (b: Buffer) => b.toString("base64url");
const deuxChiffres = (n: number) => String(n).padStart(2, "0");

const ENTITES = new Map([
  ["&", "&amp;"],
  ["<", "&lt;"],
  [">", "&gt;"],
  ['"', "&quot;"],
  ["'", "&#39;"],
]);
const echapper = (t: string) => t.replace(/[&<>"']/g, (c) => ENTITES.get(c) ?? c);

function pageHtml(titre: string, contenu: string): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${echapper(titre)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:440px;margin:32px auto;padding:0 20px;color:#1f1f1f}
.bandeau{background:#FAEEDA;color:#633806;border-radius:8px;padding:10px 12px;font-size:14px}
.carte{border:1px solid #e2e2de;border-radius:12px;padding:16px;margin:16px 0}
button{width:100%;padding:14px;border:0;border-radius:10px;font-size:16px;margin-top:10px}
.ok{background:#0F6E56;color:#fff}.non{background:#eee;color:#1f1f1f}.discret{color:#6b6b6b;font-size:14px}</style>
</head><body><p class="bandeau">Simulateur de paiement CoWork (test). Ce n'est pas Stripe : aucune carte n'est demandee.</p>
<h1>${echapper(titre)}</h1>${contenu}</body></html>`;
}

function egal(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Quelques creneaux deja pris « par d'autres clients », toujours les memes pour un jour donne. */
function prisParAutres(espaceId: string, date: string, heure: number): boolean {
  let somme = 0;
  for (const c of `${espaceId}${date}${heure}`) somme = (somme * 31 + c.charCodeAt(0)) % 1_000_003;
  return somme % 5 === 0;
}

function lireDate(texte: string | null): { a: number; m: number; j: number } | null {
  if (!texte || !/^\d{4}-\d{2}-\d{2}$/.test(texte)) return null;
  const [a, m, j] = texte.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1, j));
  return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === j ? { a, m, j } : null;
}

export function creerSimulateur(options: Options = {}): Server {
  const delaiConfirmation = options.delaiConfirmationMs ?? 3000;
  const mode = options.modePaiement ?? "stripe";
  const journal = options.journal ?? ((ligne: string) => console.log(ligne));
  const secretQr = randomBytes(32);

  const utilisateurs = new Map<string, Utilisateur>(); // cle : e-mail
  const parId = new Map<string, Utilisateur>();
  const acces = new Map<string, { userId: string; expire: number }>();
  const renouvellements = new Map<string, string>(); // jeton -> userId (usage unique)
  const reservations = new Map<string, Reservation>();
  const paiements = new Map<string, Paiement>(); // cle : userId + cle d'idempotence
  const dejaPayees = new Set<string>(); // reservations avec un paiement accepte, meme avant le webhook
  // Pages de paiement (comme les sessions Stripe Checkout) : jeton secret dans l'adresse -> paiement.
  const pages = new Map<string, { paiement: Paiement; reservation: Reservation }>();
  const pageOuverte = new Map<string, Paiement>(); // une seule page ouverte par reservation
  const minuteurs = new Set<NodeJS.Timeout>();

  const espace = (id: string) => ESPACES.find((e) => e.id === id);

  function creneaux(e: Espace, date: { a: number; m: number; j: number }, texteDate: string) {
    const liste = [];
    for (let h = PREMIERE_HEURE; h <= DERNIERE_HEURE; h++) {
      const debut = new Date(Date.UTC(date.a, date.m - 1, date.j, h));
      const fin = new Date(Date.UTC(date.a, date.m - 1, date.j, h + 1));
      const startsAt = debut.toISOString();
      const pris =
        prisParAutres(e.id, texteDate, h) ||
        [...reservations.values()].some((r) => r.spaceId === e.id && r.startsAt === startsAt && r.status !== "cancelled");
      liste.push({ startsAt, endsAt: fin.toISOString(), available: !pris });
    }
    return liste;
  }

  function nouveauxJetons(userId: string) {
    const accessToken = base64url(randomBytes(32));
    const refreshToken = base64url(randomBytes(32));
    acces.set(accessToken, { userId, expire: Date.now() + DUREE_ACCES_S * 1000 });
    renouvellements.set(refreshToken, userId);
    return { accessToken, refreshToken, expiresIn: DUREE_ACCES_S };
  }

  function connecte(req: IncomingMessage): Utilisateur {
    const entete = req.headers.authorization ?? "";
    const jeton = entete.startsWith("Bearer ") ? entete.slice(7) : "";
    const session = acces.get(jeton);
    if (!session || session.expire < Date.now()) throw new ErreurHttp(401, "unauthorized", "Non authentifie");
    const u = parId.get(session.userId);
    if (!u) throw new ErreurHttp(401, "unauthorized", "Non authentifie");
    return u;
  }

  function reservationDe(u: Utilisateur, id: string): Reservation {
    const r = reservations.get(id);
    if (!r) throw new ErreurHttp(404, "not_found", "Reservation introuvable");
    // 404 et pas 403, comme le contrat de B : on ne revele pas qu'une reservation existe.
    if (r.userId !== u.id) throw new ErreurHttp(404, "not_found", "Reservation introuvable");
    return r;
  }

  const publique = (r: Reservation) => ({ ...r }); // copie : le client ne touche jamais l'objet garde en memoire

  async function lireCorps(req: IncomingMessage): Promise<Record<string, unknown>> {
    let taille = 0;
    const morceaux: Buffer[] = [];
    for await (const morceau of req) {
      taille += (morceau as Buffer).length;
      if (taille > TAILLE_MAX_CORPS) throw new ErreurHttp(413, "payload_too_large", "Requete trop grande");
      morceaux.push(morceau as Buffer);
    }
    if (taille === 0) return {};
    try {
      const corps: unknown = JSON.parse(Buffer.concat(morceaux).toString("utf8"));
      if (typeof corps !== "object" || corps === null || Array.isArray(corps)) throw new Error();
      return corps as Record<string, unknown>;
    } catch {
      throw new ErreurHttp(400, "invalid_request", "JSON invalide");
    }
  }

  const texte = (v: unknown) => (typeof v === "string" ? v : "");

  /** Comme le webhook signe de Stripe : seul le « fournisseur de paiement » passe la reservation a payee. */
  function confirmerPlusTard(r: Reservation) {
    const minuteur = setTimeout(() => {
      minuteurs.delete(minuteur);
      if (r.status === "pending") r.status = "paid";
    }, delaiConfirmation);
    minuteur.unref();
    minuteurs.add(minuteur);
  }

  const prix = (centimes: number, devise: string) => `${(centimes / 100).toFixed(2).replace(".", ",")} ${devise}`;

  // [statut, corps JSON, page HTML]
  async function traiter(req: IncomingMessage, url: URL): Promise<[number, unknown, string?]> {
    const methode = req.method ?? "GET";
    const chemin = url.pathname;
    let m: RegExpExecArray | null;

    if (methode === "GET" && chemin === "/health") return [200, { status: "ok" }];

    // --- Page de paiement de test (joue le role de la page Stripe Checkout) ---
    if (methode === "GET" && (m = ROUTE_PAGE.exec(chemin))) {
      const session = pages.get(m[1]);
      if (!session) return [404, undefined, pageHtml("Page introuvable", "<p>Cette page de paiement n'existe pas ou a expire.</p>")];
      const { paiement, reservation: r } = session;
      if (paiement.status === "succeeded" || r.status !== "pending") {
        return [200, undefined, pageHtml("Deja paye", "<p>Cette reservation est deja payee. Tu peux revenir dans l'application.</p>")];
      }
      const nom = espace(r.spaceId)?.name ?? "Espace";
      return [
        200,
        undefined,
        pageHtml(
          "Paiement",
          `<div class="carte"><p>${echapper(nom)}</p><p><strong>${echapper(prix(paiement.amountCents, r.currency))}</strong></p></div>
<form method="post" action="/paiement-test/${m[1]}/reussi"><button class="ok" type="submit">Simuler un paiement accepte</button></form>
<form method="post" action="/paiement-test/${m[1]}/refuse"><button class="non" type="submit">Simuler une carte refusee</button></form>
<p class="discret">Avec le vrai serveur, cette page sera celle de Stripe : tu y taperas la carte de test 4242 4242 4242 4242.</p>`,
        ),
      ];
    }

    if (methode === "POST" && (m = ROUTE_PAGE_ACTION.exec(chemin))) {
      const session = pages.get(m[1]);
      if (!session) return [404, undefined, pageHtml("Page introuvable", "<p>Cette page de paiement n'existe pas ou a expire.</p>")];
      const { paiement, reservation: r } = session;
      if (m[2] === "refuse") {
        return [
          200,
          undefined,
          pageHtml("Carte refusee", `<p>Paiement refuse (test). Aucune somme n'a ete prise.</p><p><a href="/paiement-test/${m[1]}">Reessayer</a></p>`),
        ];
      }
      if (paiement.status !== "succeeded" && r.status === "pending") {
        paiement.status = "succeeded";
        dejaPayees.add(r.id);
        pageOuverte.delete(r.id);
        confirmerPlusTard(r);
      }
      return [200, undefined, pageHtml("Paiement accepte", "<p>Paiement accepte (test). Tu peux revenir dans l'application : ton QR code va s'afficher.</p>")];
    }

    if (methode === "POST" && chemin === "/auth/register") {
      const corps = await lireCorps(req);
      const email = texte(corps.email).trim().toLowerCase();
      const motDePasse = texte(corps.password);
      const nom = corps.name === undefined ? undefined : texte(corps.name);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErreurHttp(400, "validation_error", "E-mail invalide");
      if (motDePasse.length < 12 || motDePasse.length > 128) {
        throw new ErreurHttp(400, "validation_error", "Le mot de passe doit faire de 12 a 128 caracteres");
      }
      if (nom !== undefined && nom.length > 100) throw new ErreurHttp(400, "validation_error", "Nom trop long");
      if (utilisateurs.has(email)) throw new ErreurHttp(409, "conflict", "Compte deja existant");
      const sel = randomBytes(16);
      const u: Utilisateur = { id: randomUUID(), email, name: nom, sel, empreinte: scryptSync(motDePasse, sel, 32) };
      utilisateurs.set(email, u);
      parId.set(u.id, u);
      return [201, { id: u.id, email: u.email, name: u.name, role: "user" }];
    }

    if (methode === "POST" && chemin === "/auth/login") {
      const corps = await lireCorps(req);
      const u = utilisateurs.get(texte(corps.email).trim().toLowerCase());
      const motDePasse = texte(corps.password);
      // Meme reponse que le compte existe ou non : on ne revele pas quels e-mails sont inscrits.
      if (!u || !egal(scryptSync(motDePasse, u.sel, 32), u.empreinte)) {
        throw new ErreurHttp(401, "unauthorized", "Identifiants incorrects");
      }
      return [200, nouveauxJetons(u.id)];
    }

    if (methode === "POST" && chemin === "/auth/refresh") {
      const jeton = texte((await lireCorps(req)).refreshToken);
      const userId = renouvellements.get(jeton);
      if (!userId) throw new ErreurHttp(401, "unauthorized", "Jeton de renouvellement invalide");
      renouvellements.delete(jeton); // usage unique
      return [200, nouveauxJetons(userId)];
    }

    // --- Tout ce qui suit demande d'etre connecte ---
    const u = connecte(req);

    if (methode === "GET" && chemin === "/spaces") return [200, ESPACES];

    if (methode === "GET" && (m = ROUTE_DISPO.exec(chemin))) {
      const e = espace(m[1]);
      if (!e) throw new ErreurHttp(404, "not_found", "Espace introuvable");
      const texteDate = url.searchParams.get("date");
      const date = lireDate(texteDate);
      if (!date || !texteDate) throw new ErreurHttp(400, "validation_error", "Parametre date invalide (AAAA-MM-JJ)");
      return [200, creneaux(e, date, texteDate)];
    }

    if (methode === "GET" && chemin === "/bookings") {
      const miennes = [...reservations.values()].filter((r) => r.userId === u.id);
      miennes.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
      return [200, miennes.map(publique)];
    }

    if (methode === "POST" && chemin === "/bookings") {
      const corps = await lireCorps(req);
      // Comme le contrat (additionalProperties: false) : un champ en trop, par exemple un prix, est refuse.
      const enTrop = Object.keys(corps).filter((k) => !["spaceId", "startsAt", "endsAt"].includes(k));
      if (enTrop.length > 0) throw new ErreurHttp(400, "validation_error", `Champ non autorise : ${enTrop.join(", ")}`);
      const e = espace(texte(corps.spaceId));
      if (!e) throw new ErreurHttp(400, "validation_error", "Espace inconnu");
      const debut = new Date(texte(corps.startsAt));
      const fin = new Date(texte(corps.endsAt));
      const valide =
        !Number.isNaN(debut.getTime()) &&
        fin.getTime() - debut.getTime() === 3_600_000 &&
        debut.getUTCMinutes() === 0 &&
        debut.getUTCSeconds() === 0 &&
        debut.getUTCHours() >= PREMIERE_HEURE &&
        debut.getUTCHours() <= DERNIERE_HEURE &&
        debut.getTime() > Date.now();
      if (!valide) throw new ErreurHttp(400, "validation_error", "Creneau invalide");
      const a = debut.getUTCFullYear();
      const mois = debut.getUTCMonth() + 1;
      const jour = debut.getUTCDate();
      const texteDate = `${a}-${deuxChiffres(mois)}-${deuxChiffres(jour)}`;
      const creneau = creneaux(e, { a, m: mois, j: jour }, texteDate).find(
        (c) => c.startsAt === debut.toISOString(),
      );
      if (!creneau?.available) throw new ErreurHttp(409, "conflict", "Creneau deja reserve");
      const r: Reservation = {
        id: randomUUID(),
        spaceId: e.id,
        userId: u.id,
        startsAt: debut.toISOString(),
        endsAt: fin.toISOString(),
        priceCents: e.hourlyRateCents, // calcule ICI, jamais lu dans la requete
        currency: e.currency,
        status: "pending",
      };
      reservations.set(r.id, r);
      return [201, publique(r)];
    }

    if (methode === "GET" && (m = ROUTE_RESERVATION.exec(chemin))) return [200, publique(reservationDe(u, m[1]))];

    if (methode === "POST" && (m = ROUTE_PAIEMENT.exec(chemin))) {
      const r = reservationDe(u, m[1]);
      const cle = req.headers["idempotency-key"];
      if (typeof cle !== "string" || cle.length < 16 || cle.length > 128) {
        throw new ErreurHttp(400, "validation_error", "En-tete Idempotency-Key obligatoire (16 a 128 caracteres)");
      }
      const dejaVu = paiements.get(`${u.id}:${cle}`);
      if (dejaVu) {
        // Meme cle = meme operation : on renvoie le premier resultat, sans debiter une 2e fois.
        if (dejaVu.bookingId !== r.id) throw new ErreurHttp(409, "conflict", "Cle d'idempotence deja utilisee");
        return [200, dejaVu];
      }
      // Une autre cle ne permet pas de payer deux fois : des qu'un paiement est accepte, c'est fini,
      // meme si la confirmation (webhook) n'est pas encore arrivee.
      if (r.status !== "pending" || dejaPayees.has(r.id)) {
        throw new ErreurHttp(409, "conflict", "Reservation deja payee ou annulee");
      }

      if (mode === "stripe") {
        // Une page deja ouverte pour cette reservation : on renvoie la meme, jamais une deuxieme.
        const ouverte = pageOuverte.get(r.id);
        if (ouverte) {
          paiements.set(`${u.id}:${cle}`, ouverte);
          return [200, ouverte];
        }
        const hote = req.headers.host ?? "";
        if (!hoteValide(hote)) throw new ErreurHttp(400, "invalid_request", "En-tete Host invalide");
        const jeton = base64url(randomBytes(24));
        const p: Paiement = {
          id: randomUUID(),
          bookingId: r.id,
          amountCents: r.priceCents, // le montant vient de la reservation, jamais de la requete
          status: "pending",
          checkoutUrl: `http://${hote}/paiement-test/${jeton}`,
        };
        pages.set(jeton, { paiement: p, reservation: r });
        pageOuverte.set(r.id, p);
        paiements.set(`${u.id}:${cle}`, p);
        return [200, p];
      }

      const p: Paiement = { id: randomUUID(), bookingId: r.id, amountCents: r.priceCents, status: "succeeded" };
      paiements.set(`${u.id}:${cle}`, p);
      dejaPayees.add(r.id);
      confirmerPlusTard(r);
      return [200, p];
    }

    if (methode === "GET" && (m = ROUTE_QR.exec(chemin))) {
      const r = reservationDe(u, m[1]);
      if (r.status !== "paid") throw new ErreurHttp(402, "payment_required", "Paiement non confirme");
      const charge = base64url(Buffer.from(JSON.stringify({ b: r.id, f: r.startsAt, u: r.endsAt })));
      const signature = base64url(createHmac("sha256", secretQr).update(charge).digest());
      return [200, { token: `${charge}.${signature}`, validFrom: r.startsAt, validUntil: r.endsAt }];
    }

    if (methode === "POST" && chemin === "/qr/verify") {
      throw new ErreurHttp(403, "forbidden", "Reserve au role gestionnaire");
    }

    throw new ErreurHttp(404, "not_found", "Route inconnue");
  }

  const serveur = createServer((req: IncomingMessage, res: ServerResponse) => {
    const debut = Date.now();
    const url = new URL(req.url ?? "/", "http://simulateur");
    const repondre = (statut: number, corps: unknown, html?: string) => {
      if (html !== undefined) {
        res.writeHead(statut, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "Content-Security-Policy":
            "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
        });
        res.end(html);
      } else {
        res.writeHead(statut, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        res.end(corps === undefined ? "" : JSON.stringify(corps));
      }
      // Journal : methode, chemin (sans parametres), statut. Jamais de corps ni de jeton,
      // ni le jeton secret de la page de paiement.
      const chemin = url.pathname.replace(/^\/paiement-test\/[^/]+/, "/paiement-test/[jeton]");
      journal(`${req.method} ${chemin} ${statut} ${Date.now() - debut}ms`);
    };
    traiter(req, url)
      .then(([statut, corps, html]) => repondre(statut, corps, html))
      .catch((e: unknown) => {
        if (e instanceof ErreurHttp) repondre(e.statut, { error: { code: e.code, message: e.message } });
        else repondre(500, { error: { code: "internal", message: "Erreur interne" } });
      });
  });
  serveur.on("close", () => minuteurs.forEach((t) => clearTimeout(t)));
  return serveur;
}

// Demarrage quand le fichier est lance directement (node mock/simulateur.ts), pas pendant les tests.
if (process.argv[1]?.replace(/\\/g, "/").endsWith("mock/simulateur.ts")) {
  const port = Number(process.env.PORT ?? 4010);
  const serveur = creerSimulateur({ modePaiement: process.env.MODE_PAIEMENT === "simule" ? "simule" : "stripe" });
  serveur.on("error", (e: NodeJS.ErrnoException) => {
    console.error(
      e.code === "EADDRINUSE"
        ? `Le port ${port} est deja utilise : un autre simulateur (ou Prism) tourne deja. Arrete-le avec Ctrl+C.`
        : `Impossible de demarrer : ${e.message}`,
    );
    process.exit(1);
  });
  serveur.listen(port, "0.0.0.0", () => {
    console.log(`Simulateur CoWork pret sur le port ${port}. Donnees en memoire, perdues a l'arret (Ctrl+C).`);
  });
}
