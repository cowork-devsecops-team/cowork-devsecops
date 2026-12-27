// Ajoute du contexte aux alertes SARIF (Semgrep, ESLint, CodeQL) avant le tri par IA :
// quelques lignes de code avant et apres la ligne signalee (« contextRegion », comme CodeQL).
// Sans ce contexte, l'IA ne voit qu'une ligne et peut se tromper (voir ai/evaluation/README.md).
//
// Utilisation : node ai/n8n/ajouter-contexte.mjs <rapport.sarif> <dossier-du-code> [sortie.sarif]
//
// Securite : aucune ligne de contexte n'est ajoutee aux alertes qui parlent d'un secret
// (gitleaks, regles « secret », « password », « api key »...) : le contexte pourrait contenir le secret.

/* global process, console */
import { readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";

const LIGNES = 3;
const SUJET_SECRET = /secret|credential|password|passwd|api[_-]?key|private[_-]?key|token|gitleaks/i;

const [entree, dossier, sortie = entree] = process.argv.slice(2);
if (!entree || !dossier) {
  console.error("Utilisation : node ai/n8n/ajouter-contexte.mjs <rapport.sarif> <dossier-du-code> [sortie.sarif]");
  process.exit(1);
}
const racine = resolve(dossier);
const rapport = JSON.parse(readFileSync(entree, "utf8"));
const caches = new Map();

function lignesDe(uri) {
  const chemin = resolve(racine, decodeURIComponent(uri));
  // Jamais en dehors du dossier du code (pas de « ../../ » dans un rapport modifie).
  const rel = relative(racine, chemin);
  if (rel.startsWith("..") || isAbsolute(rel)) return null;
  if (!caches.has(chemin)) {
    try {
      caches.set(chemin, readFileSync(chemin, "utf8").split(/\r?\n/));
    } catch {
      caches.set(chemin, null);
    }
  }
  return caches.get(chemin);
}

let ajoutes = 0;
let ignores = 0;
for (const run of rapport.runs ?? []) {
  const outil = String(run.tool?.driver?.name ?? "");
  for (const res of run.results ?? []) {
    const loc = res.locations?.[0]?.physicalLocation;
    const ligne = loc?.region?.startLine;
    if (!loc || !ligne || SUJET_SECRET.test(`${outil} ${res.ruleId ?? ""}`)) {
      ignores += 1;
      continue;
    }
    const lignes = lignesDe(loc.artifactLocation?.uri ?? "");
    if (!lignes) {
      ignores += 1;
      continue;
    }
    const debut = Math.max(1, ligne - LIGNES);
    const fin = Math.min(lignes.length, (loc.region.endLine ?? ligne) + LIGNES);
    loc.contextRegion = { startLine: debut, endLine: fin, snippet: { text: lignes.slice(debut - 1, fin).join("\n") } };
    ajoutes += 1;
  }
}
writeFileSync(sortie, `${JSON.stringify(rapport, null, 2)}\n`);
console.log(`contexte ajoute a ${ajoutes} alerte(s), ${ignores} laissee(s) sans contexte -> ${sortie}`);
