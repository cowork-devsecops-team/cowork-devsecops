import { MemoryStore } from "express-rate-limit";

// [REMÉDIATION - ÉTAPE 5] Store mémoire adapté à une instance; Redis est requis en multi-instance.
// [REMÉDIATION - ÉTAPE 5] Store injecté dans le limiteur directement attaché à POST /login.
export const loginRateLimitStore = new MemoryStore();

// [TEST : isolation de fenêtre] Réinitialisation importée uniquement par les tests Jest.
export async function resetLoginRateLimitForTests(): Promise<void> {
  await loginRateLimitStore.resetAll();
}
