import { usePreventScreenCapture } from "expo-screen-capture";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { ErreurApi, qrDeLaReservation, SessionExpiree } from "../api";
import { etatQr, formaterCreneau, messageErreur, type JetonQr, type Reservation } from "../logique";
import { couleurs, styles } from "../styles";

interface Props {
  reservation: Reservation;
  onRetour: () => void;
  onSessionExpiree: () => void;
}

const LIBELLE_ETAT = new Map<string, string>([
  ["pas_encore_valide", "Pas encore valable : il le sera au debut de ton creneau."],
  ["valide", "Valable maintenant."],
  ["expire", "Expire : ton creneau est termine."],
]);

export function QrCode({ reservation, onRetour, onSessionExpiree }: Props) {
  // Pas de capture d'ecran ni d'enregistrement sur cet ecran : le QR ne doit pas etre partage.
  usePreventScreenCapture();

  const [jeton, setJeton] = useState<JetonQr | null>(null);
  const [erreur, setErreur] = useState("");
  const [maintenant, setMaintenant] = useState(new Date());

  const charger = useCallback(async () => {
    setErreur("");
    try {
      setJeton(await qrDeLaReservation(reservation.id));
    } catch (e) {
      if (e instanceof SessionExpiree) return onSessionExpiree();
      setErreur(e instanceof ErreurApi ? e.message : messageErreur(500));
    }
  }, [reservation.id, onSessionExpiree]);

  useEffect(() => {
    void charger();
  }, [charger]);

  // Met a jour l'etat (pas encore valable / valable / expire) toutes les 30 secondes.
  useEffect(() => {
    const minuteur = setInterval(() => setMaintenant(new Date()), 30_000);
    return () => clearInterval(minuteur);
  }, []);

  const etat = jeton ? etatQr(jeton, maintenant) : null;

  return (
    <View style={styles.ecran}>
      <Text style={styles.titre}>QR d'acces</Text>
      <Text style={styles.sousTitre}>{formaterCreneau(reservation.startsAt, reservation.endsAt)}</Text>

      <View style={[styles.carte, { alignItems: "center", paddingVertical: 28 }]}>
        {erreur ? (
          <Text style={styles.erreur}>{erreur}</Text>
        ) : jeton ? (
          <>
            <QRCode value={jeton.token} size={240} />
            <Text style={[styles.texte, { marginTop: 16, color: etat === "valide" ? couleurs.accent : couleurs.erreur }]}>
              {etat ? LIBELLE_ETAT.get(etat) : ""}
            </Text>
            <Text style={styles.texteDiscret}>Usage unique, seulement pendant ton creneau.</Text>
          </>
        ) : (
          <ActivityIndicator />
        )}
      </View>

      <Pressable style={styles.boutonDiscret} onPress={charger} accessibilityRole="button">
        <Text style={styles.texteBoutonDiscret}>Actualiser</Text>
      </Pressable>
      <Pressable style={styles.boutonDiscret} onPress={onRetour} accessibilityRole="button">
        <Text style={styles.texteBoutonDiscret}>Retour</Text>
      </Pressable>
    </View>
  );
}
