import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { creerReservation, disponibilites, ErreurApi, SessionExpiree } from "../api";
import {
  creneauxReservables,
  formaterCreneau,
  formaterPrix,
  joursProposes,
  libelleEspace,
  messageErreur,
  type Creneau,
  type Espace,
  type Reservation,
} from "../logique";
import { couleurs, styles } from "../styles";

interface Props {
  espace: Espace;
  onReserve: (reservation: Reservation) => void;
  onRetour: () => void;
  onSessionExpiree: () => void;
}

/** Etapes 2 et 3 : choisir le jour et le creneau, puis creer la reservation (statut pending). */
export function Creneaux({ espace, onReserve, onRetour, onSessionExpiree }: Props) {
  const jours = useMemo(() => joursProposes(new Date()), []);
  const [jour, setJour] = useState(jours[0].date);
  const [creneaux, setCreneaux] = useState<Creneau[]>([]);
  const [choisi, setChoisi] = useState<Creneau | null>(null);
  const [chargement, setChargement] = useState(true);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");

  const charger = useCallback(async () => {
    setChargement(true);
    setChoisi(null);
    try {
      setCreneaux(creneauxReservables(await disponibilites(espace.id, jour), new Date()));
    } catch (e) {
      if (e instanceof SessionExpiree) return onSessionExpiree();
      setErreur(e instanceof ErreurApi ? e.message : messageErreur(500));
      setCreneaux([]);
    } finally {
      setChargement(false);
    }
  }, [espace.id, jour, onSessionExpiree]);

  useEffect(() => {
    setErreur("");
    void charger();
  }, [charger]);

  async function reserver() {
    if (!choisi) return setErreur("Choisis d'abord un creneau.");
    setEnvoi(true);
    setErreur("");
    try {
      onReserve(await creerReservation(espace.id, choisi));
    } catch (e) {
      if (e instanceof SessionExpiree) return onSessionExpiree();
      if (e instanceof ErreurApi && e.statut === 409) {
        setErreur("Ce creneau vient d'etre pris. Choisis-en un autre.");
        void charger();
      } else {
        setErreur(e instanceof ErreurApi ? e.message : messageErreur(500));
      }
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <View style={styles.ecran}>
      <Text style={styles.titre}>{espace.name}</Text>
      <Text style={styles.sousTitre}>
        {libelleEspace(espace.kind)} · {formaterPrix(espace.hourlyRateCents, espace.currency)} / heure
      </Text>

      <Text style={styles.texte}>2. Choisis le jour</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginVertical: 10 }}>
        {jours.map((j) => (
          <Pressable
            key={j.date}
            onPress={() => setJour(j.date)}
            accessibilityRole="button"
            accessibilityState={{ selected: j.date === jour }}
            style={[styles.pastille, j.date === jour && styles.pastilleActive]}
          >
            <Text style={[styles.textePastille, j.date === jour && styles.textePastilleActive]}>{j.libelle}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={styles.texte}>3. Choisis le creneau</Text>
      {chargement ? (
        <ActivityIndicator style={{ marginTop: 16 }} />
      ) : (
        <FlatList
          style={{ marginTop: 10 }}
          data={creneaux}
          keyExtractor={(c) => c.startsAt}
          ListEmptyComponent={<Text style={styles.texteDiscret}>Plus aucun creneau libre ce jour-la.</Text>}
          renderItem={({ item }) => {
            const actif = choisi?.startsAt === item.startsAt;
            return (
              <Pressable
                onPress={() => setChoisi(item)}
                accessibilityRole="button"
                accessibilityState={{ selected: actif }}
                style={[styles.carte, actif && { borderColor: couleurs.accent, borderWidth: 2 }]}
              >
                <Text style={styles.texte}>{formaterCreneau(item.startsAt, item.endsAt)}</Text>
              </Pressable>
            );
          }}
        />
      )}

      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
      <Text style={styles.texteDiscret}>Le prix final est calcule par le serveur.</Text>
      <Pressable
        style={[styles.bouton, !choisi && styles.boutonInactif]}
        onPress={reserver}
        disabled={envoi || !choisi}
        accessibilityRole="button"
      >
        {envoi ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.texteBouton}>Reserver ce creneau</Text>}
      </Pressable>
      <Pressable style={[styles.boutonDiscret, { marginBottom: 24 }]} onPress={onRetour} accessibilityRole="button">
        <Text style={styles.texteBoutonDiscret}>Retour</Text>
      </Pressable>
    </View>
  );
}
