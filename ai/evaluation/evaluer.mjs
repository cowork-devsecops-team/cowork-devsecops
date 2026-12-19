// Evaluation chiffree du tri des alertes par IA (role D).
// Compare les avis de Gemini (triage.json, ecrit par n8n) aux etiquettes posees a la main
// (etiquettes.csv), puis ecrit evidence/ia/evaluation.md et evidence/ia/evaluation.json.
//
// Utilisation (a la racine du depot) :
//   node ai/evaluation/evaluer.mjs [chemin/vers/triage.json] [nom-du-resultat]
// Par defaut : ai/n8n/resultats/triage.json, resultat dans evidence/ia/evaluation.md
// Exemple : node ai/evaluation/evaluer.mjs ai/n8n/resultats/triage.json evaluation-iteration-2

/* global process, console */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = join(ICI, "..", "..");
const CHEMIN_TRIAGE = process.argv[2] ?? join(RACINE, "ai", "n8n", "resultats", "triage.json");
const CHEMIN_ETIQUETTES = join(ICI, "etiquettes.csv");
const SORTIE = join(RACINE, "evidence", "ia");
const NOM = (process.argv[3] ?? "evaluation").replace(/[^\w-]/g, "");

// ---------- Lecture des etiquettes (CSV separe par « ; », comme Excel en francais) ----------
function lireEtiquettes() {
  const lignes = readFileSync(CHEMIN_ETIQUETTES, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const entete = lignes[0].split(";").map((c) => c.trim());
  const col = (nom) => {
    const i = entete.indexOf(nom);
    if (i === -1) throw new Error(`colonne « ${nom} » absente de etiquettes.csv`);
    return i;
  };
  const [cId, cOutil, cRegle, cEtiquette] = [col("id"), col("outil"), col("regle"), col("etiquette")];
  const manquantes = [];
  const etiquettes = lignes.slice(1).map((ligne, n) => {
    const champs = ligne.split(";");
    const brute = (champs.at(cEtiquette) ?? "").trim().toLowerCase();
    let etiquette = null;
    if (brute.startsWith("vrai")) etiquette = "vrai";
    else if (brute.startsWith("faux")) etiquette = "faux";
    else manquantes.push(n + 1);
    return { numero: n + 1, id: champs.at(cId), outil: champs.at(cOutil), regle: champs.at(cRegle), etiquette };
  });
  if (manquantes.length) {
    throw new Error(
      `etiquette vide ou inconnue aux lignes ${manquantes.join(", ")} : ecris « vrai » ou « faux » dans la colonne etiquette.`,
    );
  }
  return etiquettes;
}

// ---------- Calculs ----------
const pourcent = (a, b) => (b === 0 ? "-" : `${Math.round((100 * a) / b)} %`);
const ecarteeParIA = (r) => r.verdict === "faux_positif_probable" && !r.revue_humaine;

function evaluer(etiquettes, triage) {
  const avis = new Map([...(triage.resultats ?? []), ...(triage.bloquees ?? [])].map((r) => [r.id, r]));
  const lignes = etiquettes.map((e) => ({ ...e, ia: avis.get(e.id) ?? null }));
  const absentes = lignes.filter((l) => !l.ia).map((l) => l.numero);
  if (absentes.length) throw new Error(`alertes absentes de triage.json (lignes ${absentes.join(", ")}) : relancer n8n avec le jeu complet`);

  const vrais = lignes.filter((l) => l.etiquette === "vrai");
  const faux = lignes.filter((l) => l.etiquette === "faux");
  const ecartees = lignes.filter((l) => ecarteeParIA(l.ia));
  const fauxEcartes = ecartees.filter((l) => l.etiquette === "faux");
  const vraisEcartes = ecartees.filter((l) => l.etiquette === "vrai");
  const tranchees = lignes.filter((l) => l.ia.verdict !== "incertain");
  const justes = tranchees.filter(
    (l) =>
      (l.ia.verdict === "vrai_positif_probable" && l.etiquette === "vrai") ||
      (l.ia.verdict === "faux_positif_probable" && l.etiquette === "faux"),
  );
  const matrice = Object.fromEntries(
    ["vrai_positif_probable", "faux_positif_probable", "incertain"].map((v) => [
      v,
      {
        vrai: lignes.filter((l) => l.ia.verdict === v && l.etiquette === "vrai").length,
        faux: lignes.filter((l) => l.ia.verdict === v && l.etiquette === "faux").length,
      },
    ]),
  );
  const compteRaisons = new Map();
  for (const l of lignes) for (const r of l.ia.raisons_revue ?? []) compteRaisons.set(r, (compteRaisons.get(r) ?? 0) + 1);
  const raisons = Object.fromEntries(compteRaisons);
  const envoyees = triage.envoyees_a_gemini ?? (triage.resultats ?? []).length;

  return {
    genere_le: new Date().toISOString(),
    modele: triage.modele,
    triage_genere_le: triage.genere_le,
    alertes: lignes.length,
    etiquettes_humaines: { vrais_problemes: vrais.length, fausses_alertes: faux.length },
    sans_ia: { alertes_a_lire: lignes.length, fausses_alertes_a_lire: faux.length },
    avec_ia: {
      ecartees_automatiquement: ecartees.length,
      alertes_a_lire: lignes.length - ecartees.length,
      fausses_alertes_ecartees: fauxEcartes.length,
      fausses_alertes_encore_a_lire: faux.length - fauxEcartes.length,
      vrais_problemes_ecartes_a_tort: vraisEcartes.length,
    },
    reduction_fausses_alertes: pourcent(fauxEcartes.length, faux.length),
    reduction_charge: pourcent(ecartees.length, lignes.length),
    accord: { tranchees: tranchees.length, justes: justes.length, taux: pourcent(justes.length, tranchees.length) },
    matrice,
    revue_humaine: { total: lignes.filter((l) => l.ia.revue_humaine).length, raisons },
    reponses_invalides: triage.reponses_invalides ?? 0,
    bloquees_secret: triage.bloquees_secret ?? 0,
    cout: {
      requetes_gemini: envoyees,
      jetons: triage.jetons ?? null,
      jetons_par_alerte: triage.jetons && envoyees ? Math.round(triage.jetons.total / envoyees) : null,
      duree_secondes: triage.duree_secondes ?? null,
      secondes_par_alerte: triage.duree_secondes && envoyees ? Math.round((10 * triage.duree_secondes) / envoyees) / 10 : null,
      prix: "0 € (offre gratuite de l'API Gemini)",
    },
    detail: lignes.map((l) => ({
      numero: l.numero,
      outil: l.outil,
      id: l.id,
      etiquette: l.etiquette,
      verdict: l.ia.verdict,
      confiance: l.ia.confiance ?? null,
      revue_humaine: l.ia.revue_humaine,
      ecartee: ecarteeParIA(l.ia),
      juste:
        l.ia.verdict === "incertain"
          ? null
          : (l.ia.verdict === "vrai_positif_probable") === (l.etiquette === "vrai"),
    })),
  };
}

// ---------- Rapport lisible ----------
const NOMS = new Map([
  ["vrai_positif_probable", "vrai problème"],
  ["faux_positif_probable", "fausse alerte"],
  ["incertain", "incertain"],
]);
const court = (verdict) => NOMS.get(verdict) ?? verdict;

function markdown(e) {
  const a = e.avec_ia;
  const s = e.sans_ia;
  const c = e.cout;
  const lignes = [
    "# Évaluation chiffrée du tri des alertes par IA",
    "",
    `Modèle : \`${e.modele}\` · résultats n8n du ${e.triage_genere_le} · ${e.alertes} alertes étiquetées à la main.`,
    "Méthode et jeu d'alertes : `ai/evaluation/README.md`.",
    "",
    "## Résultat principal",
    "",
    "| | Sans IA | Avec IA |",
    "|---|---|---|",
    `| Alertes à lire par un humain | ${s.alertes_a_lire} | ${a.alertes_a_lire} |`,
    `| Fausses alertes à lire | ${s.fausses_alertes_a_lire} | ${a.fausses_alertes_encore_a_lire} |`,
    `| Vrais problèmes écartés à tort | 0 | **${a.vrais_problemes_ecartes_a_tort}** |`,
    "",
    `- Fausses alertes écartées par l'IA : **${a.fausses_alertes_ecartees} sur ${s.fausses_alertes_a_lire}** (${e.reduction_fausses_alertes}).`,
    `- Charge de lecture : **${e.reduction_charge}** d'alertes en moins.`,
    `- Quand l'IA tranche (hors « incertain ») : **${e.accord.justes} justes sur ${e.accord.tranchees}** (${e.accord.taux}).`,
    "",
    "Une alerte n'est « écartée » que si l'IA dit « fausse alerte » **et** qu'aucun garde-fou ne demande de revue humaine",
    "(alerte grave, confiance < 0,6, injection, réponse invalide, secret). L'IA ne ferme rien : elle trie la file d'attente.",
    "",
    "## Avis de l'IA comparés aux étiquettes humaines",
    "",
    "| Avis de l'IA | Vrai problème (humain) | Fausse alerte (humain) |",
    "|---|---|---|",
    ...Object.entries(e.matrice).map(([v, n]) => `| ${court(v)} | ${n.vrai} | ${n.faux} |`),
    "",
    "## Garde-fous",
    "",
    `- Envoyées en revue humaine : ${e.revue_humaine.total} alertes.`,
    ...Object.entries(e.revue_humaine.raisons).map(([r, n]) => `  - ${r} : ${n}`),
    `- Réponses invalides de l'IA (devenues « incertain ») : ${e.reponses_invalides}.`,
    `- Alertes bloquées avant l'envoi (secret détecté) : ${e.bloquees_secret}.`,
    "",
    "## Coût et durée",
    "",
    "| Mesure | Valeur |",
    "|---|---|",
    `| Requêtes envoyées à Gemini | ${c.requetes_gemini} |`,
    `| Jetons (entrée / sortie / total) | ${c.jetons ? `${c.jetons.entree} / ${c.jetons.sortie} / ${c.jetons.total}` : "non mesuré"} |`,
    `| Jetons par alerte | ${c.jetons_par_alerte ?? "non mesuré"} |`,
    `| Durée totale | ${c.duree_secondes === null ? "non mesurée" : `${c.duree_secondes} s`} |`,
    `| Durée par alerte | ${c.secondes_par_alerte === null ? "non mesurée" : `${c.secondes_par_alerte} s`} (n8n espace volontairement les requêtes pour respecter le quota) |`,
    `| Prix | ${c.prix} |`,
    "",
    "## Détail",
    "",
    "| # | Outil | Étiquette | Avis de l'IA | Confiance | Revue humaine | Écartée | Juste |",
    "|---|---|---|---|---|---|---|---|",
    ...e.detail.map(
      (d) =>
        `| ${d.numero} | ${d.outil} | ${d.etiquette === "vrai" ? "vrai problème" : "fausse alerte"} | ${court(d.verdict)} | ${d.confiance ?? "-"} | ${d.revue_humaine ? "oui" : "non"} | ${d.ecartee ? "oui" : "non"} | ${d.juste === null ? "-" : d.juste ? "oui" : "**non**"} |`,
    ),
    "",
  ];
  return lignes.join("\n");
}

const resultat = evaluer(lireEtiquettes(), JSON.parse(readFileSync(CHEMIN_TRIAGE, "utf8")));
mkdirSync(SORTIE, { recursive: true });
writeFileSync(join(SORTIE, `${NOM}.json`), `${JSON.stringify(resultat, null, 2)}\n`);
writeFileSync(join(SORTIE, `${NOM}.md`), markdown(resultat));
console.log(
  `Fausses alertes ecartees : ${resultat.avec_ia.fausses_alertes_ecartees}/${resultat.sans_ia.fausses_alertes_a_lire} (${resultat.reduction_fausses_alertes}) ; ` +
    `vrais problemes ecartes a tort : ${resultat.avec_ia.vrais_problemes_ecartes_a_tort} ; ` +
    `accord : ${resultat.accord.taux}. Ecrit : evidence/ia/${NOM}.md`,
);
