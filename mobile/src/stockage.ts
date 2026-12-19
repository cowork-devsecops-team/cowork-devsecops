import * as SecureStore from "expo-secure-store";

// Les jetons de connexion vont dans le Keychain (iOS) ou le Keystore (Android), chiffres par le
// systeme. Jamais dans AsyncStorage, qui est un simple fichier lisible sur un telephone roote.
const OPTIONS: SecureStore.SecureStoreOptions = {
  // Lisibles seulement telephone deverrouille, et jamais copies sur un autre appareil.
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

const CLE_ACCES = "cowork.accessToken";
const CLE_RENOUVELLEMENT = "cowork.refreshToken";

export interface Jetons {
  accessToken: string;
  refreshToken: string;
}

export async function enregistrerJetons(jetons: Jetons): Promise<void> {
  await SecureStore.setItemAsync(CLE_ACCES, jetons.accessToken, OPTIONS);
  await SecureStore.setItemAsync(CLE_RENOUVELLEMENT, jetons.refreshToken, OPTIONS);
}

export async function lireJetons(): Promise<Jetons | null> {
  const accessToken = await SecureStore.getItemAsync(CLE_ACCES, OPTIONS);
  const refreshToken = await SecureStore.getItemAsync(CLE_RENOUVELLEMENT, OPTIONS);
  return accessToken && refreshToken ? { accessToken, refreshToken } : null;
}

export async function effacerJetons(): Promise<void> {
  await SecureStore.deleteItemAsync(CLE_ACCES, OPTIONS);
  await SecureStore.deleteItemAsync(CLE_RENOUVELLEMENT, OPTIONS);
}
