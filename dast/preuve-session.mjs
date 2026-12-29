// Prouve que ZAP a vraiment utilise la session : compte les reponses des routes privees
// dans le journal JSON de l'API. Usage : node dast/preuve-session.mjs api.log
import { readFileSync } from "node:fs";
import process from "node:process";
import console from "node:console";

const PRIVEES = ["/auth/me", "/bookings", "/qr"];
const lignes = readFileSync(process.argv[2] ?? "api.log", "utf8").split("\n");
let session = 0;
const compte = Object.fromEntries(PRIVEES.map((r) => [r, { ok: 0, refus401: 0, autres: 0, erreurs5xx: 0 }]));
let total5xx = 0;

for (const ligne of lignes) {
  let e;
  try { e = JSON.parse(ligne); } catch { continue; }
  const code = e?.res?.statusCode;
  const chemin = String(e?.req?.path ?? "").split("?")[0];
  if (!code) continue;
  if (code >= 500) total5xx++;
  const route = PRIVEES.find((r) => chemin === r || chemin.startsWith(`${r}/`));
  if (!route) continue;
  const c = compte[route];
  // GET /bookings : sans session c'est toujours 401. Un 200 ou un 400 (filtre invalide)
  // prouve donc que la session a ete acceptee.
  if (e.req.method === "GET" && chemin === "/bookings" && (code === 200 || code === 400)) session++;
  if (code >= 500) c.erreurs5xx++;
  else if (code < 300) c.ok++;
  else if (code === 401) c.refus401++;
  else c.autres++;
}

console.log("## Routes privees vues par ZAP\n");
console.log("| Route | 2xx | 401 (non connecte) | Autres 3xx/4xx | 5xx |");
console.log("| --- | --- | --- | --- | --- |");
for (const [r, c] of Object.entries(compte)) console.log(`| ${r} | ${c.ok} | ${c.refus401} | ${c.autres} | ${c.erreurs5xx} |`);
console.log(`\nErreurs 5xx sur toute l'API : ${total5xx}`);

console.log(`GET /bookings avec session acceptee : ${session}`);

// connexion-zap.sh n'appelle jamais /bookings : ces requetes viennent forcement de ZAP.
if (session === 0) {
  console.error("La session n'a jamais ete acceptee sur /bookings : le scan n'etait pas authentifie.");
  process.exit(1);
}
