import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { ErreurApi, espaces, mesReservations, SessionExpiree } from "../api";
import {
  formaterCreneau,
  formaterPrix,
  libelleStatut,
  messageErreur,
  peutPayer,
  qrDisponible,
  type Reservation,
} from "../logique";
import { styles } from "../styles";

interface Props {
  onReserver: () => void;
  onPayer: (reservation: Reservation, nomEspace?: string) => void;
  onOuvrirQr: (reservation: Reservation) => void;
  onSessionExpiree: () => void;
  onDeconnexion: () => void;
}

export function Reservations({ onReserver, onPayer, onOuvrirQr, onSessionExpiree, onDeconnexion }: Props) {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [noms, setNoms] = useState(new Map<string, string>());
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur("");
    try {
      // Les noms des espaces sont un plus : si la liste echoue, on affiche quand meme les reservations.
      const [liste, lesEspaces] = await Promise.all([mesReservations(), espaces().catch(() => [])]);
      setReservations(liste);
      setNoms(new Map(lesEspaces.map((e) => [e.id, e.name])));
    } catch (e) {
      if (e instanceof SessionExpiree) return onSessionExpiree();
      setErreur(e instanceof ErreurApi ? e.message : messageErreur(500));
    } finally {
      setChargement(false);
    }
  }, [onSessionExpiree]);

  useEffect(() => {
    void charger();
  }, [charger]);

  return (
    <View style={styles.ecran}>
      <View style={styles.ligne}>
        <Text style={styles.titre}>Mes reservations</Text>
        <Pressable onPress={onDeconnexion} accessibilityRole="button">
          <Text style={styles.texteBoutonDiscret}>Deconnexion</Text>
        </Pressable>
      </View>
      <Pressable style={[styles.bouton, { marginTop: 0, marginBottom: 16 }]} onPress={onReserver} accessibilityRole="button">
        <Text style={styles.texteBouton}>Reserver un espace</Text>
      </Pressable>
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
      <FlatList
        data={reservations}
        keyExtractor={(r) => r.id}
        refreshControl={<RefreshControl refreshing={chargement} onRefresh={charger} />}
        ListEmptyComponent={chargement ? undefined : <Text style={styles.texteDiscret}>Aucune reservation.</Text>}
        renderItem={({ item }) => {
          const nom = noms.get(item.spaceId);
          return (
            <View style={styles.carte}>
              {nom ? <Text style={styles.texte}>{nom}</Text> : null}
              <Text style={nom ? styles.texteDiscret : styles.texte}>{formaterCreneau(item.startsAt, item.endsAt)}</Text>
              <Text style={styles.texteDiscret}>
                {libelleStatut(item.status)} · {formaterPrix(item.priceCents, item.currency)}
              </Text>
              {qrDisponible(item) ? (
                <Pressable style={styles.bouton} onPress={() => onOuvrirQr(item)} accessibilityRole="button">
                  <Text style={styles.texteBouton}>Afficher le QR code</Text>
                </Pressable>
              ) : peutPayer(item) ? (
                <Pressable style={styles.bouton} onPress={() => onPayer(item, nom)} accessibilityRole="button">
                  <Text style={styles.texteBouton}>Payer</Text>
                </Pressable>
              ) : null}
            </View>
          );
        }}
      />
    </View>
  );
}
