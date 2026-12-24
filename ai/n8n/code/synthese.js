// Noeud n8n « Faire la synthese » (Code, une fois pour tous les elements).
// Regroupe les avis dans un seul objet, ecrit ensuite dans resultats/triage.json.

const resultats = $input.all().map((i) => i.json);
const compter = (filtre) => resultats.filter(filtre).length;

return [
  {
    json: {
      genere_le: new Date().toISOString(),
      modele: $("Preparer les alertes").first().json.modele,
      nb_alertes: resultats.length,
      par_verdict: {
        vrai_positif_probable: compter((r) => r.verdict === "vrai_positif_probable"),
        faux_positif_probable: compter((r) => r.verdict === "faux_positif_probable"),
        incertain: compter((r) => r.verdict === "incertain"),
      },
      a_revoir_par_un_humain: compter((r) => r.revue_humaine),
      reponses_invalides: compter((r) => !r.reponse_valide),
      resultats,
    },
  },
];
