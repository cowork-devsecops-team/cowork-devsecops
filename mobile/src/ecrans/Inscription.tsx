import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput } from "react-native";
import { ErreurApi, inscription } from "../api";
import { emailValide, messageErreur, MOT_DE_PASSE_MAX, MOT_DE_PASSE_MIN, motDePasseValide } from "../logique";
import { styles } from "../styles";

interface Props {
  onInscrit: () => void;
  onRetour: () => void;
}

export function Inscription({ onInscrit, onRetour }: Props) {
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  async function valider() {
    if (!emailValide(email)) return setErreur("Entre un e-mail valide.");
    if (!motDePasseValide(motDePasse)) {
      return setErreur(`Le mot de passe doit faire de ${MOT_DE_PASSE_MIN} a ${MOT_DE_PASSE_MAX} caracteres.`);
    }
    if (motDePasse !== confirmation) return setErreur("Les deux mots de passe ne sont pas identiques.");

    setEnCours(true);
    setErreur("");
    try {
      await inscription(email, motDePasse, nom);
      // Les mots de passe ne restent pas en memoire une fois le compte cree.
      setMotDePasse("");
      setConfirmation("");
      onInscrit();
    } catch (e) {
      if (e instanceof ErreurApi && e.statut === 409) setErreur("Un compte existe deja avec cet e-mail.");
      else setErreur(e instanceof ErreurApi ? e.message : messageErreur(500));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <ScrollView style={styles.ecran} keyboardShouldPersistTaps="handled">
      <Text style={styles.titre}>Creer un compte</Text>
      <TextInput
        style={styles.champ}
        placeholder="Nom (facultatif)"
        value={nom}
        onChangeText={setNom}
        maxLength={100}
        autoComplete="name"
        textContentType="name"
      />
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
        placeholder={`Mot de passe (${MOT_DE_PASSE_MIN} caracteres minimum)`}
        value={motDePasse}
        onChangeText={setMotDePasse}
        secureTextEntry
        autoCorrect={false}
        maxLength={MOT_DE_PASSE_MAX}
        autoComplete="new-password"
        textContentType="newPassword"
        passwordRules={`minlength: ${MOT_DE_PASSE_MIN}; maxlength: ${MOT_DE_PASSE_MAX};`}
      />
      <TextInput
        style={styles.champ}
        placeholder="Confirme le mot de passe"
        value={confirmation}
        onChangeText={setConfirmation}
        secureTextEntry
        autoCorrect={false}
        maxLength={MOT_DE_PASSE_MAX}
        autoComplete="new-password"
        textContentType="newPassword"
        onSubmitEditing={valider}
      />
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
      <Pressable style={styles.bouton} onPress={valider} disabled={enCours} accessibilityRole="button">
        {enCours ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.texteBouton}>Creer mon compte</Text>}
      </Pressable>
      <Pressable style={styles.boutonDiscret} onPress={onRetour} accessibilityRole="button">
        <Text style={styles.texteBoutonDiscret}>J'ai deja un compte</Text>
      </Pressable>
    </ScrollView>
  );
}
