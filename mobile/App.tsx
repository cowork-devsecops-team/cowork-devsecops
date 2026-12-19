import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, BackHandler, Text, View } from "react-native";
import { deconnexion, erreurConfiguration, estConnecte } from "./src/api";
import { Connexion } from "./src/ecrans/Connexion";
import { Creneaux } from "./src/ecrans/Creneaux";
import { Espaces } from "./src/ecrans/Espaces";
import { Inscription } from "./src/ecrans/Inscription";
import { Paiement } from "./src/ecrans/Paiement";
import { QrCode } from "./src/ecrans/QrCode";
import { Reservations } from "./src/ecrans/Reservations";
import type { Espace, Reservation } from "./src/logique";
import { styles } from "./src/styles";

// Parcours complet du client, sans bibliotheque de navigation (moins de dependances, donc
// moins de failles possibles) :
// connexion / inscription -> mes reservations -> espaces -> creneaux -> paiement -> QR code.
type Ecran =
  | { nom: "chargement" }
  | { nom: "connexion"; message?: string }
  | { nom: "inscription" }
  | { nom: "reservations" }
  | { nom: "espaces" }
  | { nom: "creneaux"; espace: Espace }
  | { nom: "paiement"; reservation: Reservation; nomEspace?: string }
  | { nom: "qr"; reservation: Reservation };

/** Ecran affiche par le bouton Retour d'Android (null : on laisse Android fermer l'application). */
function ecranPrecedent(ecran: Ecran): Ecran | null {
  switch (ecran.nom) {
    case "inscription":
      return { nom: "connexion" };
    case "espaces":
    case "paiement":
    case "qr":
      return { nom: "reservations" };
    case "creneaux":
      return { nom: "espaces" };
    default:
      return null;
  }
}

export default function App() {
  const [ecran, setEcran] = useState<Ecran>({ nom: "chargement" });
  const configuration = erreurConfiguration();

  useEffect(() => {
    if (configuration) return;
    estConnecte()
      .then((ok) => setEcran(ok ? { nom: "reservations" } : { nom: "connexion" }))
      .catch(() => setEcran({ nom: "connexion" }));
  }, [configuration]);

  useEffect(() => {
    const abonnement = BackHandler.addEventListener("hardwareBackPress", () => {
      const precedent = ecranPrecedent(ecran);
      if (!precedent) return false;
      setEcran(precedent);
      return true;
    });
    return () => abonnement.remove();
  }, [ecran]);

  const versReservations = useCallback(() => setEcran({ nom: "reservations" }), []);
  const sessionExpiree = useCallback(
    () => setEcran({ nom: "connexion", message: "Session expiree : reconnecte-toi." }),
    [],
  );
  const seDeconnecter = useCallback(async () => {
    await deconnexion();
    setEcran({ nom: "connexion" });
  }, []);

  let contenu;
  if (configuration) {
    contenu = (
      <View style={styles.centre}>
        <Text style={styles.erreur}>{configuration}</Text>
      </View>
    );
  } else {
    switch (ecran.nom) {
      case "chargement":
        contenu = (
          <View style={styles.centre}>
            <ActivityIndicator />
          </View>
        );
        break;
      case "connexion":
        contenu = (
          <Connexion
            message={ecran.message}
            onConnecte={versReservations}
            onInscription={() => setEcran({ nom: "inscription" })}
          />
        );
        break;
      case "inscription":
        contenu = <Inscription onInscrit={versReservations} onRetour={() => setEcran({ nom: "connexion" })} />;
        break;
      case "reservations":
        contenu = (
          <Reservations
            onReserver={() => setEcran({ nom: "espaces" })}
            onPayer={(reservation, nomEspace) => setEcran({ nom: "paiement", reservation, nomEspace })}
            onOuvrirQr={(reservation) => setEcran({ nom: "qr", reservation })}
            onSessionExpiree={sessionExpiree}
            onDeconnexion={seDeconnecter}
          />
        );
        break;
      case "espaces":
        contenu = (
          <Espaces
            onChoisir={(espace) => setEcran({ nom: "creneaux", espace })}
            onRetour={versReservations}
            onSessionExpiree={sessionExpiree}
          />
        );
        break;
      case "creneaux": {
        const espace = ecran.espace;
        contenu = (
          <Creneaux
            espace={espace}
            onReserve={(reservation) => setEcran({ nom: "paiement", reservation, nomEspace: espace.name })}
            onRetour={() => setEcran({ nom: "espaces" })}
            onSessionExpiree={sessionExpiree}
          />
        );
        break;
      }
      case "paiement":
        contenu = (
          <Paiement
            reservation={ecran.reservation}
            nomEspace={ecran.nomEspace}
            onPaye={(reservation) => setEcran({ nom: "qr", reservation })}
            onRetour={versReservations}
            onSessionExpiree={sessionExpiree}
          />
        );
        break;
      case "qr":
        contenu = (
          <QrCode reservation={ecran.reservation} onRetour={versReservations} onSessionExpiree={sessionExpiree} />
        );
        break;
    }
  }

  return (
    <>
      {contenu}
      <StatusBar style="dark" />
    </>
  );
}
