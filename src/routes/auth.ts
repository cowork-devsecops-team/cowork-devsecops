import { Router, Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import rateLimit from "express-rate-limit";
import { config } from "../config";
import { db, UserRow } from "../db";
import { AppError } from "../middleware/errors";
import {
  requireAuth,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  type AuthRequest,
} from "../middleware/requireAuth";
import {
  CSRF_COOKIE_NAME,
  CSRF_COOKIE_OPTIONS,
  generateCsrfToken,
  requireCsrf,
} from "../middleware/requireCsrf";
import { loginSchema, registerSchema } from "../schemas/auth";
import { logAuthAudit } from "../auditLogger";
import { loginRateLimitStore } from "../middleware/loginRateLimit";

export const authRouter = Router();

// [SÉCURITÉ : CSRF global sur le router auth] Applique requireCsrf à toutes les méthodes mutantes
// du router (POST, PUT, PATCH, DELETE) ; les GET restent libres pour /csrf et /me.
// Ce middleware au niveau du router satisfait l'analyse de flux statique de CodeQL.
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
function csrfOnMutations(req: Request, res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }
  requireCsrf(req, res, next);
}
authRouter.use(csrfOnMutations);

const SESSION_MAX_AGE_MS = 60 * 60 * 1000;
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString("hex"), 10);

function toPublicUser(user: Pick<UserRow, "id" | "email" | "name" | "role">) {
  return {
    id: user.id,
    email: user.email,
    ...(user.name !== null ? { name: user.name } : {}),
    role: user.role,
  };
}

authRouter.get("/csrf", (_req: Request, res: Response) => {
  const csrfToken = generateCsrfToken();
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...CSRF_COOKIE_OPTIONS,
    maxAge: SESSION_MAX_AGE_MS,
  });
  res.status(200).json({ csrfToken });
});

// [SÉCURITÉ : limiteur d'inscription] Le limiteur express-rate-limit est attaché directement au handler.
authRouter.post("/register", rateLimit({
  windowMs: config.authRateLimitWindowMs,
  limit: config.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
}), async (req: Request, res: Response) => {
  const { email, password, name } = registerSchema.parse(req.body ?? {});

  const newUser = {
    id: crypto.randomUUID(),
    email,
    name: name && name.length > 0 ? name : null,
    passwordHash: await bcrypt.hash(password, 10),
    role: "user" as const,
  };

  try {
    db.prepare(
      "INSERT INTO users (id, email, name, password_hash, role) VALUES (?, ?, ?, ?, ?)"
    ).run(newUser.id, newUser.email, newUser.name, newUser.passwordHash, newUser.role);
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      err.code === "SQLITE_CONSTRAINT_UNIQUE"
    ) {
      throw new AppError(409, "email_exists", "Un compte existe déjà avec cet email");
    }
    throw err;
  }

  res.status(201).json(toPublicUser(newUser));
});

// [REMÉDIATION - ÉTAPE 5] Limiteur explicite reconnu par CodeQL, avec audit JSON conservé.
authRouter.post("/login", rateLimit({
  windowMs: config.loginRateLimitWindowMs,
  limit: config.loginRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  store: loginRateLimitStore,
  handler: (req, res) => {
    logAuthAudit("AUTH_RATE_LIMITED", req, null, 429, "rate_limit_exceeded");
    res.status(429).json({
      error: {
        code: "rate_limited",
        message: "Trop de tentatives de connexion. Réessayez plus tard.",
      },
    });
  },
}), async (req: Request, res: Response) => {
  const { email, password } = loginSchema.parse(req.body ?? {});

  const user = db
    .prepare(
      "SELECT id, email, name, password_hash AS passwordHash, role FROM users WHERE email = ?"
    )
    .get(email) as UserRow | undefined;

  const hashToCompare = user ? user.passwordHash : DUMMY_PASSWORD_HASH;
  const isPasswordValid = await bcrypt.compare(password, hashToCompare);

  if (!user || !isPasswordValid) {
    // [OBSERVABILITÉ : échec de connexion] L'audit interne conserve l'identité connue sans modifier la réponse publique.
    logAuthAudit("AUTH_FAILED", req, user?.id ?? null, 401, "invalid_credentials");
    throw new AppError(401, "invalid_credentials", "Identifiants invalides");
  }

  // [OBSERVABILITÉ : connexion réussie] Seuls les champs d'audit autorisés sont transmis au logger.
  logAuthAudit("AUTH_SUCCESS", req, user.id, 200, "credentials_valid");

  const token = jwt.sign(
    { sub: user.id, role: user.role },
    config.jwtSecret,
    { algorithm: "HS256", expiresIn: "1h" }
  );

  const csrfToken = generateCsrfToken();

  res.cookie(SESSION_COOKIE_NAME, token, {
    ...SESSION_COOKIE_OPTIONS,
    maxAge: SESSION_MAX_AGE_MS,
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...CSRF_COOKIE_OPTIONS,
    maxAge: SESSION_MAX_AGE_MS,
  });

  res.status(200).json({
    user: toPublicUser(user),
    csrfToken,
  });
});

// [SÉCURITÉ : limiteur de déconnexion] Protège l'autorisation directement dans la chaîne de route.
authRouter.post("/logout", rateLimit({
  windowMs: config.authRateLimitWindowMs,
  limit: config.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
}), requireAuth, (_req: AuthRequest, res: Response) => {
  // Express 5 ignore expires/maxAge dans clearCookie et demande les memes attributs de scope
  res.clearCookie(SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS);
  res.clearCookie(CSRF_COOKIE_NAME, CSRF_COOKIE_OPTIONS);
  res.status(200).json({ message: "Déconnecté" });
});

// [SÉCURITÉ : limiteur de profil] Protège la lecture DB et l'autorisation directement sur la route.
authRouter.get("/me", rateLimit({
  windowMs: config.authRateLimitWindowMs,
  limit: config.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
}), requireAuth, (req: AuthRequest, res: Response) => {
  const user = db
    .prepare("SELECT id, email, name, role FROM users WHERE id = ?")
    .get(req.userId) as Omit<UserRow, "passwordHash"> | undefined;

  if (!user) {
    throw new AppError(404, "not_found", "Utilisateur introuvable");
  }

  res.status(200).json(toPublicUser(user));
});
