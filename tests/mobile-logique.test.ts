import {
  adresseApi,
  creneauxReservables,
  dateLocale,
  emailValide,
  etatQr,
  formaterCreneau,
  formaterPrix,
  joursProposes,
  libelleEspace,
  libelleStatut,
  messageErreur,
  motDePasseValide,
  peutPayer,
  qrDisponible,
  urlPaiementAutorisee,
} from "../mobile/src/logique";

// Logique de l'application mobile (role D), testee sans telephone.

describe("mobile : adresse de l'API", () => {
  it("accepte HTTP en developpement (Prism sur le PC)", () => {
    expect(adresseApi("http://192.168.1.10:4010/", true)).toBe("http://192.168.1.10:4010");
  });

  it("exige HTTPS hors developpement : mot de passe et jetons ne circulent jamais en clair", () => {
    expect(() => adresseApi("http://api.cowork.example", false)).toThrow(/HTTPS/);
    expect(adresseApi("https://api.cowork.example", false)).toBe("https://api.cowork.example");
  });

  it("refuse une adresse absente ou invalide", () => {
    expect(() => adresseApi(undefined, true)).toThrow(/EXPO_PUBLIC_API_URL/);
    expect(() => adresseApi("ftp://x", true)).toThrow();
  });
});

describe("mobile : affichage", () => {
  it("valide l'e-mail avant d'appeler l'API", () => {
    expect(emailValide("etudiant@example.com")).toBe(true);
    expect(emailValide("pas-un-email")).toBe(false);
  });

  it("traduit le statut d'une reservation", () => {
    expect(libelleStatut("paid")).toBe("Payee");
    expect(libelleStatut("bizarre")).toBe("Statut inconnu");
  });

  it("n'affiche le QR que pour une reservation payee", () => {
    expect(qrDisponible({ status: "paid" })).toBe(true);
    expect(qrDisponible({ status: "pending" })).toBe(false);
  });

  it("formate un creneau et un prix", () => {
    const debut = new Date(2026, 11, 14, 9, 0).toISOString(); // lundi 14 decembre 2026, heure locale
    const fin = new Date(2026, 11, 14, 10, 30).toISOString();
    expect(formaterCreneau(debut, fin)).toBe("lun. 14 dec. · 09:00 - 10:30");
    expect(formaterCreneau("n'importe quoi", fin)).toBe("Creneau inconnu");
    expect(formaterPrix(5000, "MAD")).toBe("50,00 MAD");
  });
});

describe("mobile : validite du QR (meme regle que le serveur)", () => {
  const jeton = { validFrom: "2026-12-14T09:00:00Z", validUntil: "2026-12-14T10:00:00Z" };

  it("avant, pendant et apres le creneau", () => {
    expect(etatQr(jeton, new Date("2026-12-14T08:59:00Z"))).toBe("pas_encore_valide");
    expect(etatQr(jeton, new Date("2026-12-14T09:30:00Z"))).toBe("valide");
    expect(etatQr(jeton, new Date("2026-12-14T10:01:00Z"))).toBe("expire");
  });
});

describe("mobile : messages d'erreur", () => {
  it("donne un message simple, sans detail technique du serveur", () => {
    expect(messageErreur(0)).toMatch(/injoignable/);
    expect(messageErreur(401)).toMatch(/Identifiants incorrects/);
    expect(messageErreur(402)).toMatch(/Paiement non confirme/);
    expect(messageErreur(429)).toMatch(/Trop de tentatives/);
    expect(messageErreur(503)).toMatch(/serveur a un probleme/);
  });
});

describe("mobile : inscription", () => {
  it("applique la meme regle de mot de passe que l'API (12 a 128 caracteres)", () => {
    expect(motDePasseValide("court")).toBe(false);
    expect(motDePasseValide("a".repeat(11))).toBe(false);
    expect(motDePasseValide("a".repeat(12))).toBe(true);
    expect(motDePasseValide("a".repeat(129))).toBe(false);
  });
});

describe("mobile : parcours de reservation", () => {
  it("nomme le type d'espace", () => {
    expect(libelleEspace("desk")).toBe("Poste de travail");
    expect(libelleEspace("meeting_room")).toBe("Salle de reunion");
    expect(libelleEspace("autre")).toBe("Espace");
  });

  it("propose 7 jours a partir d'aujourd'hui, au format attendu par l'API", () => {
    const jours = joursProposes(new Date(2026, 11, 30, 18, 0)); // 30 decembre, passe au mois suivant
    expect(jours).toHaveLength(7);
    expect(jours[0]).toEqual({ date: "2026-12-30", libelle: "Aujourd'hui" });
    expect(jours[1]).toEqual({ date: "2026-12-31", libelle: "Demain" });
    expect(jours[2]).toEqual({ date: "2027-01-01", libelle: "ven. 1 janv." });
    expect(dateLocale(new Date(2027, 0, 5))).toBe("2027-01-05");
  });

  it("ne garde que les creneaux libres et pas encore commences, dans l'ordre", () => {
    const maintenant = new Date("2026-12-14T10:30:00Z");
    const creneaux = [
      { startsAt: "2026-12-14T13:00:00Z", endsAt: "2026-12-14T14:00:00Z", available: true },
      { startsAt: "2026-12-14T10:00:00Z", endsAt: "2026-12-14T11:00:00Z", available: true }, // deja commence
      { startsAt: "2026-12-14T12:00:00Z", endsAt: "2026-12-14T13:00:00Z", available: false }, // deja pris
      { startsAt: "2026-12-14T11:00:00Z", endsAt: "2026-12-14T12:00:00Z", available: true },
    ];
    expect(creneauxReservables(creneaux, maintenant).map((c) => c.startsAt)).toEqual([
      "2026-12-14T11:00:00Z",
      "2026-12-14T13:00:00Z",
    ]);
  });

  it("ne propose de payer qu'une reservation en attente", () => {
    expect(peutPayer({ status: "pending" })).toBe(true);
    expect(peutPayer({ status: "paid" })).toBe(false);
    expect(peutPayer({ status: "cancelled" })).toBe(false);
  });

  it("explique un conflit (creneau pris, deja paye)", () => {
    expect(messageErreur(409)).toMatch(/deja pris ou deja fait/);
  });
});

describe("mobile : page de paiement Stripe", () => {
  const api = "http://192.168.0.11:4010";

  it("accepte la page Stripe Checkout en HTTPS", () => {
    expect(urlPaiementAutorisee("https://checkout.stripe.com/c/pay/cs_test_a1b2", "https://api.cowork.ma", false)).toBe(true);
  });

  it("refuse toute autre page en production, meme si elle ressemble a Stripe", () => {
    for (const piege of [
      "http://checkout.stripe.com/c/pay/cs_test",
      "https://checkout.stripe.com.pirate.ma/c/pay",
      "https://checkout.stripe.com@pirate.ma/c/pay",
      "https://checkout.stripe.com:8443/c/pay",
      "https://pirate.ma/checkout.stripe.com",
      "javascript:alert(1)",
      "",
    ]) {
      expect(urlPaiementAutorisee(piege, "https://api.cowork.ma", false)).toBe(false);
    }
  });

  it("en developpement, accepte aussi le simulateur, mais seulement a l'adresse de l'API", () => {
    expect(urlPaiementAutorisee(`${api}/paiement-test/abc`, api, true)).toBe(true);
    expect(urlPaiementAutorisee(`${api}/paiement-test/abc`, api, false)).toBe(false);
    expect(urlPaiementAutorisee("http://192.168.0.12:4010/paiement-test/abc", api, true)).toBe(false);
    expect(urlPaiementAutorisee("http://192.168.0.11:4011/paiement-test/abc", api, true)).toBe(false);
  });
});
