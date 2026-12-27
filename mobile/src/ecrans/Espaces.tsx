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
          <Pressable style={styles.carteEspace} onPress={() => onChoisir(item)} accessibilityRole="button">
            <View
              style={[
                styles.vignetteEspace,
                item.kind === "meeting_room" ? styles.vignetteSalle : styles.vignettePoste,
              ]}
            />
            <View style={styles.carteEspaceCorps}>
              <View style={styles.carteEspaceEntete}>
                <Text style={styles.etiquetteEspace}>{libelleEspace(item.kind).toUpperCase()}</Text>
                <View style={styles.badgeCapacite}>
                  <Text style={styles.texteBadgeCapacite}>
                    {item.capacity} {item.capacity === 1 ? "pers." : "pers."}
                  </Text>
                </View>
              </View>
              <Text style={styles.nomEspace}>{item.name}</Text>
              <View style={styles.carteEspaceDiviseur} />
              <View style={styles.carteEspacePied}>
                <Text style={styles.prixEspace}>
                  {formaterPrix(item.hourlyRateCents, item.currency)}
                  <Text style={styles.prixEspaceUnite}> / heure</Text>
                </Text>
                <Text style={styles.flecheEspace}>→</Text>
              </View>
            </View>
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
