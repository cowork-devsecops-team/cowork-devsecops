import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { ErreurApi, espaces as listerEspaces, SessionExpiree } from "../api";
import { formaterPrix, libelleEspace, messageErreur, type Espace } from "../logique";
import { styles } from "../styles";

interface Props {
  onChoisir: (espace: Espace) => void;
  onRetour: () => void;
  onSessionExpiree: () => void;
}

/** Etape 1 de la reservation : choisir un poste de travail ou une salle. */
export function Espaces({ onChoisir, onRetour, onSessionExpiree }: Props) {
  const [liste, setListe] = useState<Espace[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur("");
    try {
      setListe(await listerEspaces());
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
      <Text style={styles.titre}>Reserver</Text>
      <Text style={styles.sousTitre}>1. Choisis un espace</Text>
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
      <FlatList
        data={liste}
        keyExtractor={(e) => e.id}
        refreshControl={<RefreshControl refreshing={chargement} onRefresh={charger} />}
        ListEmptyComponent={chargement ? undefined : <Text style={styles.texteDiscret}>Aucun espace disponible.</Text>}
        renderItem={({ item }) => (
          <Pressable style={styles.carte} onPress={() => onChoisir(item)} accessibilityRole="button">
            <Text style={styles.texte}>{item.name}</Text>
            <Text style={styles.texteDiscret}>
              {libelleEspace(item.kind)} · {item.capacity} pers. · {formaterPrix(item.hourlyRateCents, item.currency)} / heure
            </Text>
          </Pressable>
        )}
        ListFooterComponent={
          <Pressable style={styles.boutonDiscret} onPress={onRetour} accessibilityRole="button">
            <Text style={styles.texteBoutonDiscret}>Retour</Text>
          </Pressable>
        }
      />
    </View>
  );
}
