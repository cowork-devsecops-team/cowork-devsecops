// Noeud n8n « Valider la reponse » (Code, une fois par element).
// Ne fait jamais confiance a la reponse du modele (OWASP LLM05) : format, valeurs et garde-fous
// sont reverifies ici. Une reponse fausse ou absente devient « incertain » + revue humaine.

const VERDICTS = ["vrai_positif_probable", "faux_positif_probable", "incertain"];
const PRIORITES = ["critique", "haute", "moyenne", "basse", "info"];
const CONFIANCE_MIN = 0.6;

// Meme masquage qu'avant l'envoi : rien ne doit fuiter dans les resultats (OWASP LLM02).
// Applique aussi bien a la reponse du modele (explication, correctif) qu'a une erreur d'API
// recopiee telle quelle : les deux peuvent contenir une donnee interdite (section 4).
function luhnValide(chiffres) {
  let somme = 0;
  let double = false;
  for (let i = chiffres.length - 1; i >= 0; i--) {
    let n = Number(chiffres[i]);
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    somme += n;
    double = !double;
  }
  return somme % 10 === 0;
}

function masquer(valeur) {
  let s = String(valeur ?? "");
  s = s.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, "[MASQUE:CLE_PRIVEE]");
  s = s.replace(/\beyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]{5,}/g, "[MASQUE:JWT]");
  s = s.replace(/\b(?:sk|pk|rk)_(?:test|live)_[0-9A-Za-z]{8,}/g, "[MASQUE:CLE_STRIPE]");
  s = s.replace(/\bwhsec_[0-9A-Za-z]{8,}/g, "[MASQUE:SECRET_WEBHOOK]");
  s = s.replace(/\bAIza[0-9A-Za-z_-]{30,}/g, "[MASQUE:CLE_GOOGLE]");
  s = s.replace(/\bAQ\.[\w-]{30,}/g, "[MASQUE:CLE_GOOGLE]"); // nouvelles cles d'autorisation Google
  s = s.replace(/\b(?:ghp|gho|ghs|ghu|github_pat)_[0-9A-Za-z_]{20,}/g, "[MASQUE:JETON_GITHUB]");
  s = s.replace(/\bAKIA[0-9A-Z]{16}\b/g, "[MASQUE:CLE_AWS]");
  s = s.replace(/\bBearer\s+[\w.~+/=-]+/gi, "Bearer [MASQUE:JETON]");
  s = s.replace(
    /((?:password|passwd|pwd|mot_?de_?passe|secret|token|api[_-]?key|apikey|authorization|cookie|qr_signing_key|metrics_token)["']?\s*[:=]\s*["']?)([^"'\s,;&}]+)/gi,
    "$1[MASQUE:VALEUR]",
  );
  s = s.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[MASQUE:EMAIL]");
  s = s.replace(/\b\d(?:[ -]?\d){12,18}\b/g, (m) => (luhnValide(m.replace(/\D/g, "")) ? "[MASQUE:NUMERO_CARTE]" : m));
  s = s.replace(/\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g, "[MASQUE:IP]");
  s = s.replace(/\b(?:[0-9A-Fa-f]{1,4}:){2,7}[0-9A-Fa-f]{1,4}\b/g, "[MASQUE:IP]");
  return s;
}

const prep = $("Preparer les alertes").item.json;
const alerte = prep.alerte;
const reponse = $json;

let avis = null;
let erreur = null;
try {
  if (reponse.error) {
    const e = reponse.error;
    const detail = typeof e === "string" ? e : `${e.status ?? ""} ${e.message ?? ""}`;
    throw new Error(`erreur de l'API Gemini : ${detail}`.trim());
  }
  const brut = (reponse.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  if (!brut) throw new Error("reponse vide");
  const v = JSON.parse(brut);
  if (!VERDICTS.includes(v.verdict)) throw new Error("verdict inconnu");
  if (!PRIORITES.includes(v.priorite)) throw new Error("priorite inconnue");
  if (typeof v.confiance !== "number" || v.confiance < 0 || v.confiance > 1) throw new Error("confiance hors de 0..1");
  if (typeof v.explication !== "string" || !v.explication.trim()) throw new Error("explication vide");
  if (typeof v.correctif !== "string") throw new Error("correctif absent");
  if (typeof v.revue_humaine !== "boolean") throw new Error("revue_humaine absent");
  avis = v;
} catch (e) {
  // L'API peut recopier des donnees de la requete dans son message d'erreur : on masque pareil.
  erreur = masquer(String(e.message ?? e)).slice(0, 300);
}

const raisons = [];
if (!avis) raisons.push("reponse invalide ou absente");
if (avis?.revue_humaine) raisons.push("demandee par le modele");
if (avis && avis.confiance < CONFIANCE_MIN) raisons.push(`confiance < ${CONFIANCE_MIN}`);
if (prep.suspicion_injection) raisons.push("suspicion d'injection de prompt dans l'alerte");
// Gravite donnee par l'OUTIL : riskcode ZAP 3 (High) ou niveau SARIF "error" (poids 3).
// Attention : dans « Informational (High) », High est la CONFIANCE de ZAP, pas la gravite.
const grave = Number(alerte.poids ?? 0) >= 3;
if (avis && grave && avis.verdict === "faux_positif_probable") {
  raisons.push("alerte grave declaree faux positif : decision humaine obligatoire");
}
// Meme chose si le modele ne classe pas l'alerte en faux positif mais lui donne quand meme
// une priorite basse : une alerte grave pour l'outil ne doit jamais ressortir sous-evaluee
// sans qu'un humain la regarde.
const PRIORITES_BASSES = ["basse", "info"];
if (avis && grave && PRIORITES_BASSES.includes(avis.priorite)) {
  raisons.push("alerte grave mais priorite sous-evaluee par le modele : decision humaine obligatoire");
}

return {
  json: {
    id: alerte.id,
    source: alerte.source,
    outil: alerte.outil,
    regle: alerte.regle,
    severite_outil: alerte.severite_outil,
    verdict: avis ? avis.verdict : "incertain",
    confiance: avis ? avis.confiance : 0,
    priorite: avis ? avis.priorite : "moyenne",
    explication: avis ? masquer(avis.explication) : "",
    correctif: avis ? masquer(avis.correctif) : "",
    revue_humaine: raisons.length > 0,
    raisons_revue: raisons,
    reponse_valide: Boolean(avis),
    erreur,
  },
};
