// Noeud n8n « Faire la synthese » (Code, une fois pour tous les elements).
// Regroupe les avis dans un seul objet, ecrit ensuite dans resultats/triage.json.
// Ajoute les alertes BLOQUEES (secret detecte, jamais envoyees a Gemini), la duree et les jetons.

const resultats = $input.all().map((i) => i.json);
const prepares = $("Preparer les alertes").all().map((i) => i.json);
const compter = (filtre) => resultats.filter(filtre).length;

const bloquees = prepares
  .filter((p) => p.bloque)
  .map((p) => ({
    id: p.alerte.id,
    source: p.alerte.source,
    outil: p.alerte.outil,
    regle: p.alerte.regle,
    secrets_detectes: p.secrets_detectes,
    verdict: "incertain",
    revue_humaine: true,
    raisons_revue: ["secret detecte : alerte non envoyee a Gemini"],
  }));

const debut = prepares[0]?.debut;
const fin = new Date();
const duree = debut ? Math.round((fin.getTime() - new Date(debut).getTime()) / 100) / 10 : null;
const jetons = resultats.reduce(
  (t, r) => ({
    entree: t.entree + (r.jetons?.entree ?? 0),
    sortie: t.sortie + (r.jetons?.sortie ?? 0),
    total: t.total + (r.jetons?.total ?? 0),
  }),
  { entree: 0, sortie: 0, total: 0 },
);

return [
  {
    json: {
      genere_le: fin.toISOString(),
      modele: $("Preparer les alertes").first().json.modele,
      nb_alertes: resultats.length + bloquees.length,
      envoyees_a_gemini: resultats.length,
      bloquees_secret: bloquees.length,
      par_verdict: {
        vrai_positif_probable: compter((r) => r.verdict === "vrai_positif_probable"),
        faux_positif_probable: compter((r) => r.verdict === "faux_positif_probable"),
        incertain: compter((r) => r.verdict === "incertain") + bloquees.length,
      },
      a_revoir_par_un_humain: compter((r) => r.revue_humaine) + bloquees.length,
      reponses_invalides: compter((r) => !r.reponse_valide),
      duree_secondes: duree,
      jetons,
      resultats,
      bloquees,
    },
  },
];
