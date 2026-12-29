import { randomUUID } from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, Text, View } from "react-native";
import { adresseDeLApi, ErreurApi, lireReservation, payer, SessionExpiree } from "../api";
import {
  formaterCreneau,
  formaterPrix,
  messageErreur,
  qrDisponible,
  urlPaiementAutorisee,
  type Reservation,
} from "../logique";
import { styles } from "../styles";

interface Props {
  reservation: Reservation;
  nomEspace?: string;
  onPaye: (reservation: Reservation) => void;
  onRetour: () => void;
  onSessionExpiree: () => void;
}

// pret : bouton Payer. page : la page Stripe est ouverte, on attend la confirmation du serveur.
type Etat = "pret" | "envoi" | "page" | "en_attente" | "refuse" | "impossible";

const INTERVALLE_MS = 3_000;
const ESSAIS_MAX = 60; // environ 3 minutes d'attente

/**
 * Etape 4 : payer avec Stripe Checkout.
 * - L'application n'envoie aucun montant et ne voit jamais la carte : le client la tape sur la page
 *   Stripe, ouverte dans le navigateur du telephone.
 * - Elle ne decide jamais que c'est paye : elle demande au serveur, qui l'apprend de Stripe (webhook signe).
 */
export function Paiement({ reservation, nomEspace, onPaye, onRetour, onSessionExpiree }: Props) {
  // Cle d'idempotence aleatoire (generateur cryptographique), gardee pour les nouveaux essais :
  // le serveur renvoie alors la meme page de paiement au lieu d'en creer une deuxieme.
  const cle = useRef(randomUUID());
  const actif = useRef(true);
  const essais = useRef(0);
  const [etat, setEtat] = useState<Etat>("pret");
  const [page, setPage] = useState<string | null>(null);
  const [erreur, setErreur] = useState("");

  useEffect(
    () => () => {
      actif.current = false;
    },
    [],
  );

  /** Demande au serveur si la reservation est payee. */
  const verifier = useCallback(async () => {
    try {
      const aJour = await lireReservation(reservation.id);
      if (!actif.current) return;
      if (qrDisponible(aJour)) {
        WebBrowser.dismissBrowser().catch(() => undefined); // iPhone : referme la page Stripe
        onPaye(aJour);
      }
    } catch (e) {
      if (e instanceof SessionExpiree) onSessionExpiree();
      // autre erreur : passagere, on reessaie au tour suivant
    }
  }, [reservation.id, onPaye, onSessionExpiree]);

  // Pendant que la page de paiement est ouverte : on verifie toutes les 3 s, et des que
  // l'utilisateur revient dans l'application.
  useEffect(() => {
    if (etat !== "page") return;
    essais.current = 0;
    const minuteur = setInterval(() => {
      essais.current += 1;
      if (essais.current > ESSAIS_MAX) {
        clearInterval(minuteur);
        setEtat("en_attente");
        return;
      }
      void verifier();
    }, INTERVALLE_MS);
    const abonnement = AppState.addEventListener("change", (s) => {
      if (s === "active") void verifier();
    });
    return () => {
      clearInterval(minuteur);
      abonnement.remove();
    };
  }, [etat, verifier]);

  async function ouvrir(url: string) {
    // Jamais une page qui ne serait pas Stripe (ou le simulateur en developpement).
    if (!urlPaiementAutorisee(url, adresseDeLApi(), __DEV__)) {
      setEtat("impossible");
      setErreur("Adresse de paiement refusee : ce n'est pas une page Stripe.");
      return;
    }
    setPage(url);
    setEtat("page");
    try {
      await WebBrowser.openBrowserAsync(url);
      void verifier(); // iPhone : la promesse se termine quand la page est fermee
    } catch {
      setErreur("Impossible d'ouvrir la page de paiement.");
    }
  }

  async function lancerPaiement() {
    setEtat("envoi");
    setErreur("");
    try {
      const paiement = await payer(reservation.id, cle.current);
      if (paiement.status === "pending" && paiement.checkoutUrl) return ouvrir(paiement.checkoutUrl);
      if (paiement.status === "succeeded") {
        setEtat("page"); // paiement simule : on attend juste la confirmation
        return;
      }
      setEtat("refuse");
      cle.current = randomUUID(); // paiement refuse : un nouvel essai est une nouvelle operation
    } catch (e) {
      if (e instanceof SessionExpiree) return onSessionExpiree();
      if (e instanceof ErreurApi && e.statut === 409) {
        setEtat("impossible");
        setErreur("Cette reservation est deja payee ou annulee.");
        return;
      }
      // Reseau coupe ou erreur serveur : on garde la MEME cle, le serveur ne debitera pas deux fois.
      setEtat("pret");
      setErreur(e instanceof ErreurApi ? e.message : messageErreur(500));
    }
  }

  return (
    <View style={styles.ecran}>
      <Text style={styles.titre}>Paiement</Text>
      <Text style={styles.sousTitre}>4. Verifie et paie</Text>

      <View style={styles.carte}>
        {nomEspace ? <Text style={styles.texte}>{nomEspace}</Text> : null}
        <Text style={styles.texteDiscret}>{formaterCreneau(reservation.startsAt, reservation.endsAt)}</Text>
        <Text style={[styles.texte, { marginTop: 10, fontWeight: "600" }]}>
          {formaterPrix(reservation.priceCents, reservation.currency)}
        </Text>
        <Text style={styles.texteDiscret}>Montant calcule par le serveur.</Text>
      </View>

      <Text style={styles.texteDiscret}>
        Le paiement se fait sur la page securisee de Stripe (mode test). L'application ne voit jamais ta carte.
      </Text>

      {erreur ? <Text style={[styles.erreur, { marginTop: 12 }]}>{erreur}</Text> : null}
      {etat === "refuse" ? <Text style={[styles.erreur, { marginTop: 12 }]}>Paiement refuse. Tu peux reessayer.</Text> : null}

      {etat === "page" ? (
        <View style={{ marginTop: 16, alignItems: "center" }}>
          <ActivityIndicator />
          <Text style={[styles.texteDiscret, { textAlign: "center" }]}>
            Paie sur la page qui s'est ouverte, puis reviens ici. Ton QR code s'affichera des que le serveur aura
            recu la confirmation.
          </Text>
          {page ? (
            <Pressable style={styles.boutonDiscret} onPress={() => ouvrir(page)} accessibilityRole="button">
              <Text style={styles.texteBoutonDiscret}>Rouvrir la page de paiement</Text>
            </Pressable>
          ) : null}
          <Pressable style={styles.boutonDiscret} onPress={verifier} accessibilityRole="button">
            <Text style={styles.texteBoutonDiscret}>J'ai paye : verifier</Text>
          </Pressable>
        </View>
      ) : null}

      {etat === "en_attente" ? (
        <Text style={[styles.succes, { marginTop: 12 }]}>
          Pas encore de confirmation. Si tu as paye, ton QR code apparaitra dans « Mes reservations ».
        </Text>
      ) : null}

      {etat === "pret" || etat === "envoi" || etat === "refuse" ? (
        <Pressable style={styles.bouton} onPress={lancerPaiement} disabled={etat === "envoi"} accessibilityRole="button">
          {etat === "envoi" ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.texteBouton}>Payer</Text>}
        </Pressable>
      ) : null}
      <Pressable style={styles.boutonDiscret} onPress={onRetour} accessibilityRole="button">
        <Text style={styles.texteBoutonDiscret}>{etat === "en_attente" ? "Mes reservations" : "Plus tard"}</Text>
      </Pressable>
    </View>
  );
}
