import { StyleSheet } from "react-native";

// Couleurs alignees sur le design system web (web/src/styles/cowork.css),
// pour que le mobile ait exactement le meme rendu visuel que le site.
export const couleurs = {
  fond: "#F7F8F7", // --bg-page
  carte: "#FFFFFF", // --surface
  texte: "#111827", // --text-primary
  discret: "#6B7280", // --text-muted
  accent: "#0E6B52", // --emerald
  erreur: "#B91C1C", // --error-text
  bordure: "#E5E7EB", // --border-light
};

export const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: couleurs.fond, paddingTop: 56, paddingHorizontal: 20 },
  centre: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  titre: { fontSize: 28, fontWeight: "600", color: couleurs.texte, marginBottom: 24 },
  sousTitre: { fontSize: 15, color: couleurs.discret, marginBottom: 16 },
  champ: {
    backgroundColor: couleurs.carte,
    borderColor: couleurs.bordure,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 12,
    color: couleurs.texte,
  },
  bouton: {
    backgroundColor: couleurs.accent,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 8,
  },
  boutonInactif: { opacity: 0.45 },
  boutonDiscret: { paddingVertical: 10, alignItems: "center" },
  pastille: {
    borderColor: couleurs.bordure,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
    backgroundColor: couleurs.carte,
  },
  pastilleActive: { backgroundColor: couleurs.accent, borderColor: couleurs.accent },
  textePastille: { fontSize: 14, color: couleurs.texte },
  textePastilleActive: { color: "#FFFFFF", fontWeight: "600" },
  succes: { color: couleurs.accent, fontSize: 15, marginBottom: 8 },
  texteBouton: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
  texteBoutonDiscret: { color: couleurs.accent, fontSize: 15, fontWeight: "600" },
  erreur: { color: couleurs.erreur, fontSize: 14, marginBottom: 8 },
  carte: {
    backgroundColor: couleurs.carte,
    borderColor: couleurs.bordure,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  ligne: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  texte: { fontSize: 15, color: couleurs.texte },
  texteDiscret: { fontSize: 14, color: couleurs.discret, marginTop: 4 },
  carteEspace: {
    backgroundColor: couleurs.carte,
    borderColor: couleurs.bordure,
    borderWidth: 1,
    borderRadius: 14,
    overflow: "hidden",
    marginBottom: 12,
  },
  vignetteEspace: { height: 64 },
  vignettePoste: { backgroundColor: "#E7F2EE" },
  vignetteSalle: { backgroundColor: "#EDEBE3" },
  carteEspaceCorps: { padding: 16 },
  carteEspaceEntete: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  etiquetteEspace: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5, color: couleurs.accent },
  badgeCapacite: {
    backgroundColor: couleurs.fond,
    borderColor: couleurs.bordure,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  texteBadgeCapacite: { fontSize: 12, color: couleurs.discret, fontWeight: "600" },
  nomEspace: { fontSize: 17, fontWeight: "700", color: couleurs.texte, marginTop: 6 },
  carteEspaceDiviseur: { height: 1, backgroundColor: couleurs.bordure, marginTop: 13, marginBottom: 13 },
  carteEspacePied: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  prixEspace: { fontSize: 16, fontWeight: "800", color: couleurs.accent },
  prixEspaceUnite: { fontSize: 12, fontWeight: "500", color: couleurs.discret },
  flecheEspace: { fontSize: 16, color: couleurs.accent, fontWeight: "700" },
});
