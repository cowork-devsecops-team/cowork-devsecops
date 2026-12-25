import rateLimit, { MemoryStore } from "express-rate-limit";
import { config } from "../config";
import { logAuthAudit } from "../auditLogger";

// [REMÉDIATION - ÉTAPE 5] Store mémoire adapté à une instance; Redis est requis en multi-instance.
const loginRateLimitStore = new MemoryStore();

// [SÉCURITÉ : anti-brute-force] Limite par IP calculée par Express avec trust proxy explicite.
export const loginRateLimiter = rateLimit({
  windowMs: config.loginRateLimitWindowMs,
  limit: config.loginRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  store: loginRateLimitStore,
  handler: (req, res) => {
    // [OBSERVABILITÉ : blocage de rafale] L'événement ne contient aucun secret de requête.
    logAuthAudit("AUTH_RATE_LIMITED", req, null, 429, "rate_limit_exceeded");
    res.status(429).json({
      error: {
        code: "rate_limited",
        message: "Trop de tentatives de connexion. Réessayez plus tard.",
      },
    });
  },
});

// [TEST : isolation de fenêtre] Réinitialisation importée uniquement par les tests Jest.
export async function resetLoginRateLimitForTests(): Promise<void> {
  await loginRateLimitStore.resetAll();
}
