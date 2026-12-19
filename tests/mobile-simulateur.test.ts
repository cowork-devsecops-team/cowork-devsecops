import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { creerSimulateur, ESPACES } from "../mobile/mock/simulateur";

// Le simulateur sert a tester l'application mobile sans le vrai serveur. On verifie qu'il applique
// les memes regles de securite que celles attendues du backend (contrat openapi.yaml).

let serveur: Server; // mode « simule » : paiement accepte tout de suite
let serveurStripe: Server; // mode « stripe » : page de paiement, comme Stripe Checkout
let base = "";
let baseStripe = "";
const journalStripe: string[] = [];

async function demarrer(s: Server): Promise<string> {
  await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
}

beforeAll(async () => {
  serveur = creerSimulateur({ modePaiement: "simule", delaiConfirmationMs: 50, journal: () => undefined });
  serveurStripe = creerSimulateur({ delaiConfirmationMs: 50, journal: (l) => journalStripe.push(l) });
  base = await demarrer(serveur);
  baseStripe = await demarrer(serveurStripe);
});

afterAll(async () => {
  await new Promise((ok) => serveur.close(ok));
  await new Promise((ok) => serveurStripe.close(ok));
});

const JSON_H = { "Content-Type": "application/json" };
// Cles d'idempotence de test, sans hasard : rien qui ressemble a un vrai secret pour gitleaks.
const cleTest = (nom: string) => `idem-${nom}`.padEnd(20, "-");
const attendre = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function appel(chemin: string, init: RequestInit = {}, adresse = base) {
  const r = await fetch(adresse + chemin, init);
  const texte = await r.text();
  return { statut: r.status, corps: texte ? JSON.parse(texte) : undefined };
}

async function compte(email: string, adresse = base) {
  const corpsCompte = JSON.stringify({ email, password: "mot-de-passe-de-test" });
  await appel("/auth/register", { method: "POST", headers: JSON_H, body: corpsCompte }, adresse);
  const { corps } = await appel("/auth/login", { method: "POST", headers: JSON_H, body: corpsCompte }, adresse);
  return { ...JSON_H, Authorization: `Bearer ${corps.accessToken}` };
}

function demain(): string {
  return new Date(Date.now() + 86_400_000).toISOString().slice(0, 10); // jour UTC
}

async function creneauLibre(entetes: Record<string, string>, espaceId: string, adresse = base) {
  const { corps } = await appel(`/spaces/${espaceId}/availability?date=${demain()}`, { headers: entetes }, adresse);
  return (corps as { startsAt: string; endsAt: string; available: boolean }[]).filter((c) => c.available);
}

describe("simulateur mobile : creneaux", () => {
  it("propose des creneaux d'une heure entre 09:00 et 17:00 UTC (contrat de B)", async () => {
    const moi = await compte("creneaux@test.ma");
    const { corps } = await appel(`/spaces/${ESPACES[0].id}/availability?date=${demain()}`, { headers: moi });
    const heures = (corps as { startsAt: string; endsAt: string }[]).map((c) => new Date(c.startsAt).getUTCHours());
    expect(heures).toEqual([9, 10, 11, 12, 13, 14, 15, 16]);
    expect(corps[7].endsAt).toMatch(/T17:00:00\.000Z$/);
  });
});

describe("simulateur mobile : comptes", () => {
  it("refuse un mot de passe de moins de 12 caracteres et un e-mail deja inscrit", async () => {
    const court = await appel("/auth/register", {
      method: "POST",
      headers: JSON_H,
      body: JSON.stringify({ email: "court@test.ma", password: "court" }),
    });
    expect(court.statut).toBe(400);
    await compte("double@test.ma");
    const double = await appel("/auth/register", {
      method: "POST",
      headers: JSON_H,
      body: JSON.stringify({ email: "double@test.ma", password: "mot-de-passe-de-test" }),
    });
    expect(double.statut).toBe(409);
  });

  it("repond pareil pour un mauvais mot de passe et un compte inconnu", async () => {
    await compte("connu@test.ma");
    const mauvais = await appel("/auth/login", {
      method: "POST",
      headers: JSON_H,
      body: JSON.stringify({ email: "connu@test.ma", password: "pas-le-bon-mot-de-passe" }),
    });
    const inconnu = await appel("/auth/login", {
      method: "POST",
      headers: JSON_H,
      body: JSON.stringify({ email: "inconnu@test.ma", password: "pas-le-bon-mot-de-passe" }),
    });
    expect(mauvais).toEqual(inconnu);
    expect(mauvais.statut).toBe(401);
  });

  it("le jeton de renouvellement ne sert qu'une fois", async () => {
    await compte("refresh@test.ma");
    const { corps } = await appel("/auth/login", {
      method: "POST",
      headers: JSON_H,
      body: JSON.stringify({ email: "refresh@test.ma", password: "mot-de-passe-de-test" }),
    });
    const corpsRefresh = JSON.stringify({ refreshToken: corps.refreshToken });
    expect((await appel("/auth/refresh", { method: "POST", headers: JSON_H, body: corpsRefresh })).statut).toBe(200);
    expect((await appel("/auth/refresh", { method: "POST", headers: JSON_H, body: corpsRefresh })).statut).toBe(401);
  });

  it("refuse les routes protegees sans jeton", async () => {
    expect((await appel("/spaces")).statut).toBe(401);
    expect((await appel("/bookings")).statut).toBe(401);
  });
});

describe("simulateur mobile : reservation, paiement simule, QR", () => {
  it("parcours complet : prix calcule par le serveur, paiement unique, QR seulement apres confirmation", async () => {
    const moi = await compte("parcours@test.ma");
    const salle = ESPACES[2];
    const [creneau, autreCreneau] = await creneauLibre(moi, salle.id);

    // Un prix envoye par le client est refuse.
    const triche = await appel("/bookings", {
      method: "POST",
      headers: moi,
      body: JSON.stringify({ spaceId: salle.id, startsAt: autreCreneau.startsAt, endsAt: autreCreneau.endsAt, priceCents: 1 }),
    });
    expect(triche.statut).toBe(400);

    const creation = await appel("/bookings", {
      method: "POST",
      headers: moi,
      body: JSON.stringify({ spaceId: salle.id, startsAt: creneau.startsAt, endsAt: creneau.endsAt }),
    });
    expect(creation.statut).toBe(201);
    expect(creation.corps).toMatchObject({ status: "pending", priceCents: salle.hourlyRateCents });
    const id = creation.corps.id as string;

    // Le meme creneau ne peut pas etre reserve deux fois.
    const doublon = await appel("/bookings", {
      method: "POST",
      headers: moi,
      body: JSON.stringify({ spaceId: salle.id, startsAt: creneau.startsAt, endsAt: creneau.endsAt }),
    });
    expect(doublon.statut).toBe(409);

    // Pas de QR avant le paiement.
    expect((await appel(`/bookings/${id}/qr`, { headers: moi })).statut).toBe(402);

    // Paiement : la cle d'idempotence est obligatoire.
    expect((await appel(`/bookings/${id}/payment`, { method: "POST", headers: moi })).statut).toBe(400);
    const cle = cleTest("premiere");
    const paiement = await appel(`/bookings/${id}/payment`, { method: "POST", headers: { ...moi, "Idempotency-Key": cle } });
    expect(paiement.statut).toBe(200);
    expect(paiement.corps).toMatchObject({ status: "succeeded", amountCents: salle.hourlyRateCents });

    // Meme cle : meme paiement, pas de second debit. Autre cle : refuse, meme avant la confirmation.
    const rejeu = await appel(`/bookings/${id}/payment`, { method: "POST", headers: { ...moi, "Idempotency-Key": cle } });
    expect(rejeu.corps.id).toBe(paiement.corps.id);
    const second = await appel(`/bookings/${id}/payment`, {
      method: "POST",
      headers: { ...moi, "Idempotency-Key": cleTest("autre") },
    });
    expect(second.statut).toBe(409);

    // La reservation ne devient « payee » qu'apres la confirmation (webhook simule).
    await attendre(120);
    expect((await appel(`/bookings/${id}`, { headers: moi })).corps.status).toBe("paid");
    const qr = await appel(`/bookings/${id}/qr`, { headers: moi });
    expect(qr.statut).toBe(200);
    expect(qr.corps).toMatchObject({ validFrom: creneau.startsAt, validUntil: creneau.endsAt });
    expect(qr.corps.token).toMatch(/^[\w-]+\.[\w-]+$/);
  });

  it("un autre utilisateur ne voit ni la reservation ni le QR (404, sans reveler qu'elle existe)", async () => {
    const proprietaire = await compte("proprio@test.ma");
    const curieux = await compte("curieux@test.ma");
    const salle = ESPACES[0];
    const [creneau] = await creneauLibre(proprietaire, salle.id);
    const { corps } = await appel("/bookings", {
      method: "POST",
      headers: proprietaire,
      body: JSON.stringify({ spaceId: salle.id, startsAt: creneau.startsAt, endsAt: creneau.endsAt }),
    });
    expect((await appel(`/bookings/${corps.id}`, { headers: curieux })).statut).toBe(404);
    expect((await appel(`/bookings/${corps.id}/qr`, { headers: curieux })).statut).toBe(404);
    expect((await appel("/bookings", { headers: curieux })).corps).toEqual([]);
  });

  it("refuse une date invalide et un JSON casse", async () => {
    const moi = await compte("validation@test.ma");
    expect((await appel(`/spaces/${ESPACES[0].id}/availability?date=2026-13-45`, { headers: moi })).statut).toBe(400);
    expect((await appel("/bookings", { method: "POST", headers: moi, body: "{pas du json" })).statut).toBe(400);
  });
});

describe("simulateur mobile : paiement avec une page de type Stripe Checkout", () => {
  it("renvoie une page de paiement, une seule par reservation, et confirme seulement apres paiement sur la page", async () => {
    const moi = await compte("stripe@test.ma", baseStripe);
    const salle = ESPACES[3];
    const [creneau] = await creneauLibre(moi, salle.id, baseStripe);
    const { corps: resa } = await appel(
      "/bookings",
      { method: "POST", headers: moi, body: JSON.stringify({ spaceId: salle.id, startsAt: creneau.startsAt, endsAt: creneau.endsAt }) },
      baseStripe,
    );

    const payer = (cle: string) =>
      appel(`/bookings/${resa.id}/payment`, { method: "POST", headers: { ...moi, "Idempotency-Key": cle } }, baseStripe);
    const p1 = await payer(cleTest("stripe"));
    expect(p1.statut).toBe(200);
    expect(p1.corps).toMatchObject({ status: "pending", amountCents: salle.hourlyRateCents });
    expect(p1.corps.checkoutUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/paiement-test\/[\w-]{20,64}$/);

    // Meme cle ou autre cle : toujours la MEME page (jamais deux sessions de paiement ouvertes).
    expect((await payer(cleTest("stripe"))).corps.checkoutUrl).toBe(p1.corps.checkoutUrl);
    expect((await payer(cleTest("stripe-autre"))).corps.checkoutUrl).toBe(p1.corps.checkoutUrl);

    // La page : HTML protege (CSP), avec le montant calcule par le serveur.
    const chemin = new URL(p1.corps.checkoutUrl).pathname;
    const page = await fetch(baseStripe + chemin);
    expect(page.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(await page.text()).toContain("200,00 MAD");

    // Carte refusee : rien ne change, toujours pas de QR.
    await fetch(`${baseStripe}${chemin}/refuse`, { method: "POST" });
    await attendre(120);
    expect((await appel(`/bookings/${resa.id}/qr`, { headers: moi }, baseStripe)).statut).toBe(402);

    // Paiement accepte sur la page, puis confirmation (webhook simule) : QR disponible.
    await fetch(`${baseStripe}${chemin}/reussi`, { method: "POST" });
    await attendre(120);
    expect((await appel(`/bookings/${resa.id}`, { headers: moi }, baseStripe)).corps.status).toBe("paid");
    expect((await appel(`/bookings/${resa.id}/qr`, { headers: moi }, baseStripe)).statut).toBe(200);

    // Ensuite, plus de nouveau paiement possible.
    expect((await payer(cleTest("encore"))).statut).toBe(409);

    // Le jeton secret de la page n'apparait jamais dans le journal.
    const jeton = chemin.split("/").pop() as string;
    expect(journalStripe.join("\n")).not.toContain(jeton);
    expect(journalStripe.join("\n")).toContain("/paiement-test/[jeton]");
  });

  it("une page inconnue repond 404", async () => {
    expect((await fetch(`${baseStripe}/paiement-test/${"x".repeat(32)}`)).status).toBe(404);
  });
});
