import { MemoryStore } from "express-rate-limit";

// [REMÉDIATION - ÉTAPE 5] Store mémoire par instance d'routeur : un store partagé
// entre plusieurs createAuthRouter provoque ERR_ERL_STORE_REUSE (express-rate-limit v7+).
// Redis est requis en multi-instance.
const loginStores = new Set<MemoryStore>();

export function createLoginRateLimitStore(): MemoryStore {
  const store = new MemoryStore();
  loginStores.add(store);
  return store;
}

// [TEST : isolation de fenêtre] Réinitialise tous les stores de login créés dans le processus.
export async function resetLoginRateLimitForTests(): Promise<void> {
  // On conserve les références : un clear empêcherait de réinitialiser l'app courante.
  await Promise.all([...loginStores].map((store) => store.resetAll()));
}