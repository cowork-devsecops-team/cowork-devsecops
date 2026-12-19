// Compare plusieurs iterations de l'evaluation (role D) et ecrit evidence/ia/comparaison-iterations.md.
// Chaque iteration est un fichier evidence/ia/<nom>.json ecrit par evaluer.mjs.
//
// Utilisation (a la racine du depot) :
//   node ai/evaluation/comparer.mjs evaluation evaluation-iteration-2 evaluation-iteration-3

/* global process, console */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));
const DOSSIER = join(ICI, "..", "..", "evidence", "ia");
const noms = process.argv.slice(2).map((n) => n.replace(/[^\w-]/g, ""));
if (noms.length < 2) {
  console.error("Donne au moins deux noms, par exemple : evaluation evaluation-iteration-2");
  process.exit(1);
}

const passages = noms.map((nom) => ({ nom, ...JSON.parse(readFileSync(join(DOSSIER, `${nom}.json`), "utf8")) }));
const titres = passages.map((p, i) => `Itération ${i + 1}`);

const MOTS = { vrai_positif_probable: "vrai problème", faux_positif_probable: "fausse alerte", incertain: "incertain" };
const avis = (d) => `${MOTS[d.verdict] ?? d.verdict}${d.ecartee ? " (écartée)" : d.revue_humaine ? " (revue)" : ""}`;

const ligne = (cellules) => `| ${cellules.join(" | ")} |`;
const tableau = (entete, lignes) => [ligne(entete), ligne(entete.map(() => "---")), ...lignes.map(ligne)].join("\n");

const mesures = [
  ["Fausses alertes écartées", (p) => `${p.avec_ia.fausses_alertes_ecartees} / ${p.etiquettes_humaines.fausses_alertes} (${p.reduction_fausses_alertes})`],
  ["**Vrais problèmes écartés à tort**", (p) => `**${p.avec_ia.vrais_problemes_ecartes_a_tort}**`],
  ["Alertes à lire par un humain", (p) => `${p.avec_ia.alertes_a_lire} / ${p.alertes}`],
  ["Accord quand l'IA tranche", (p) => `${p.accord.justes} / ${p.accord.tranchees} (${p.accord.taux})`],
  ["Réponses invalides (erreur Gemini)", (p) => String(p.reponses_invalides)],
  ["Jetons par alerte", (p) => String(p.cout.jetons_par_alerte)],
  ["Durée totale", (p) => `${p.cout.duree_secondes} s`],
];

const changees = passages[0].detail
  .map((d, i) => ({ numero: d.numero, outil: d.outil, etiquette: d.etiquette, avis: passages.map((p) => p.detail[i]) }))
  .filter((a) => new Set(a.avis.map(avis)).size > 1);

const md = `# Comparaison des itérations de l'évaluation IA

Mêmes 30 alertes, mêmes étiquettes humaines. Fichiers comparés : ${passages.map((p, i) => `${titres[i]} = \`${p.nom}.md\``).join(", ")}.

${tableau(["Mesure", ...titres], mesures.map(([nom, f]) => [nom, ...passages.map(f)]))}

## Alertes dont l'avis a changé

${changees.length === 0 ? "Aucune." : tableau(
    ["#", "Outil", "Étiquette humaine", ...titres],
    changees.map((a) => [a.numero, a.outil, a.etiquette === "vrai" ? "vrai problème" : "fausse alerte", ...a.avis.map(avis)]),
  )}

« (écartée) » : l'IA a dit « fausse alerte » et aucun garde-fou n'a demandé de revue humaine.
« (revue) » : un humain doit relire l'alerte.

Attention : le modèle ne répond pas toujours pareil d'un passage à l'autre (et Gemini renvoie parfois une
erreur 503). Une différence d'une ou deux alertes peut venir du hasard, pas seulement du changement testé.
`;

writeFileSync(join(DOSSIER, "comparaison-iterations.md"), md);
console.log(`Ecrit : evidence/ia/comparaison-iterations.md (${changees.length} alertes ont change d'avis)`);
