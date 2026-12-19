import { useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { connexion, ErreurApi } from "../api";
import { emailValide, messageErreur } from "../logique";
import { styles } from "../styles";

interface Props {
  message?: string;
  onConnecte: () => void;
  onInscription: () => void;
}

export function Connexion({ message, onConnecte, onInscription }: Props) {
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState(message ?? "");
  const [enCours, setEnCours] = useState(false);

  async function valider() {
    if (!emailValide(email) || !motDePasse) {
      setErreur("Entre un e-mail valide et ton mot de passe.");
      return;
    }
    setEnCours(true);
    setErreur("");
    try {
      await connexion(email, motDePasse);
      setMotDePasse(""); // le mot de passe ne reste pas en memoire apres la connexion
      onConnecte();
    } catch (e) {
      setErreur(e instanceof ErreurApi ? e.message : messageErreur(500));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <View style={styles.ecran}>
      <Text style={styles.titre}>CoWork</Text>
      <Text style={styles.sousTitre}>Reserve un poste ou une salle, puis entre avec ton QR code.</Text>
      <TextInput
        style={styles.champ}
        placeholder="E-mail"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="username"
      />
      <TextInput
        style={styles.champ}
        placeholder="Mot de passe"
        value={motDePasse}
        onChangeText={setMotDePasse}
        secureTextEntry // texte masque, et le clavier ne memorise pas la saisie
        autoCorrect={false}
        autoComplete="password"
        textContentType="password"
        onSubmitEditing={valider}
      />
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
      <Pressable style={styles.bouton} onPress={valider} disabled={enCours} accessibilityRole="button">
        {enCours ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.texteBouton}>Se connecter</Text>}
      </Pressable>
      <Pressable style={styles.boutonDiscret} onPress={onInscription} accessibilityRole="button">
        <Text style={styles.texteBoutonDiscret}>Creer un compte</Text>
      </Pressable>
    </View>
  );
}
