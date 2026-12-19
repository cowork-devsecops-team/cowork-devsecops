// Noeud n8n « Valider la reponse » (Code, une fois par element).
// Ne fait jamais confiance a la reponse du modele (OWASP LLM05) : format, valeurs et garde-fous
// sont reverifies ici. Une reponse fausse ou absente devient « incertain » + revue humaine.

const VERDICTS = ["vrai_positif_probable", "faux_positif_probable", "incertain"];
const PRIORITES = ["critique", "haute", "moyenne", "basse", "info"];
const CONFIANCE_MIN = 0.6;

// Meme masquage qu'avant l'envoi : rien ne doit fuiter dans les resultats (OWASP LLM02).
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
  erreur = String(e.message ?? e).slice(0, 300);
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
// Une alerte sur un SECRET (cle en dur, mot de passe, jeton...) n'est jamais ecartee par l'IA seule :
// la preuve (la valeur) est souvent ailleurs dans le fichier, l'IA ne la voit pas (evaluation, iteration 1).
const sujetSecret = /secret|credential|password|passwd|api[_-]?key|private[_-]?key|hard-?coded|gitleaks/i.test(
  `${alerte.outil ?? ""} ${alerte.regle_id ?? ""} ${alerte.regle ?? ""}`,
);
if (avis && sujetSecret && avis.verdict === "faux_positif_probable") {
  raisons.push("alerte sur un secret declaree faux positif : decision humaine obligatoire");
}

// Cout : jetons comptes par Gemini (usageMetadata), quand la reponse est arrivee.
const usage = reponse.usageMetadata;
const jetons = usage
  ? {
      entree: usage.promptTokenCount ?? 0,
      sortie: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
      total: usage.totalTokenCount ?? 0,
    }
  : null;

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
    jetons,
  },
};
