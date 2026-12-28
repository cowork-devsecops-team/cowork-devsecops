// Tests unitaires du script CI de tri IA (ai/ci/triage.mjs).
// Lancer avec : node --test ai/ci
import { test } from "node:test";
import assert from "node:assert/strict";
import { masquer, valider, contientSecret } from "./triage.mjs";

function reponseGemini(partielle) {
  const v = {
    verdict: "vrai_positif_probable",
    confiance: 0.95,
    priorite: "haute",
    explication: "ok",
    correctif: "ok",
    revue_humaine: false,
    ...partielle,
  };
  return { candidates: [{ content: { parts: [{ text: JSON.stringify(v) }] } }] };
}

test("alerte grave -> revue humaine obligatoire, meme si le modele dit vrai positif confiant", () => {
  const alerte = { id: "zap:1", source: "x", outil: "zap", poids: 3 };
  const r = valider(alerte, false, reponseGemini({ priorite: "haute" }));
  assert.equal(r.revue_humaine, true);
  assert.ok(r.raisons_revue.some((raison) => raison.includes("alerte grave")));
});

test("alerte grave -> revue humaine obligatoire aussi si le modele dit faux positif", () => {
  const alerte = { id: "zap:2", source: "x", outil: "zap", poids: 3 };
  const r = valider(alerte, false, reponseGemini({ verdict: "faux_positif_probable", priorite: "info" }));
  assert.equal(r.revue_humaine, true);
});

test("alerte legere (poids < 3) -> pas de revue humaine forcee si tout va bien", () => {
  const alerte = { id: "zap:3", source: "x", outil: "zap", poids: 1 };
  const r = valider(alerte, false, reponseGemini({ confiance: 0.95 }));
  assert.equal(r.revue_humaine, false);
});

test("masquage IPv6 : forme abregee avec double deux-points", () => {
  assert.equal(masquer("adresse 2001:db8::1 vue"), "adresse [MASQUE:IP] vue");
  assert.equal(masquer("loopback ::1 ici"), "loopback [MASQUE:IP] ici");
  assert.equal(masquer("lien local fe80::1"), "lien local [MASQUE:IP]");
});

test("masquage IPv6 : forme complete (8 groupes)", () => {
  assert.equal(
    masquer("2001:0db8:0000:0000:0000:0000:0000:0001 complet"),
    "[MASQUE:IP] complet",
  );
});

test("masquage IPv6 : ne masque pas une heure (faux positif evite)", () => {
  assert.equal(masquer("il est 12:30:45 maintenant"), "il est 12:30:45 maintenant");
});

test("masquage IPv4 toujours fonctionnel", () => {
  assert.equal(masquer("ip 192.168.1.1 vue"), "ip [MASQUE:IP] vue");
});

test("un faux secret (cle AWS) est detecte et doit etre bloque avant l'envoi a Gemini", () => {
  const alerteAvecFauxSecret = { description: "cle trouvee : AKIAABCDEFGHIJKLMNOP dans le code" };
  assert.equal(contientSecret(alerteAvecFauxSecret), true);
});

test("une alerte normale (sans secret) n'est pas bloquee", () => {
  const alerteNormale = { description: "injection SQL possible sur routes/search.ts:23" };
  assert.equal(contientSecret(alerteNormale), false);
});
