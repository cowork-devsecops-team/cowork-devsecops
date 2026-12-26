import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import rateLimit from "express-rate-limit";
import type { RequestHandler } from "express";
import { config } from "../config";
import { AppError } from "../middleware/errors";
import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  type AuthRequest,
} from "../middleware/requireAuth";
import {
  CSRF_COOKIE_NAME,
  CSRF_COOKIE_OPTIONS,
  generateCsrfToken,
} from "../middleware/requireCsrf";
import { loginSchema, registerSchema } from "../schemas/auth";
import { logAuthAudit } from "../auditLogger";
import { loginRateLimitStore } from "../middleware/loginRateLimit";
import { EmailExistsError } from "../repositories/users";
import type { UserAccount, UsersRepository } from "../repositories/users";

export interface AuthRouterDeps {
  /** Store utilisateur : PostgreSQL en production, mémoire en local/tests. */
  users: UsersRepository;
  /** Middleware requireAuth compatible (createRequireAuth(users) en prod). */
  requireAuth: RequestHandler;
}

const SESSION_MAX_AGE_MS = 60 * 60 * 1000;
const LOGIN_FAILURE_LIMIT = 5;
const LOGIN_LOCK_SECONDS = 15 * 60;
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString("hex"), 10);

function toPublicUser(user: Pick<UserAccount, "id" | "email" | "name" | "role">) {
  return {
    id: user.id,
    email: user.email,
    ...(user.name != null ? { name: user.name } : {}),
    role: user.role,
  };
}

export function createAuthRouter({ users, requireAuth }: AuthRouterDeps): Router {
  const authRouter = Router();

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

    const passwordHash = await bcrypt.hash(password, 10);

    let created: UserAccount;
    try {
      created = await users.create({
        email,
        passwordHash,
        role: "user",
        name: name ?? null,
      });
    } catch (error) {
      if (error instanceof EmailExistsError) {
        throw new AppError(409, "email_exists", "Un compte existe déjà avec cet email");
      }
      throw error;
    }

    res.status(201).json(toPublicUser(created));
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

    const user = await users.findByEmail(email);

    const hashToCompare = user ? user.passwordHash : DUMMY_PASSWORD_HASH;
    const isPasswordValid = await bcrypt.compare(password, hashToCompare);
    const accountLocked = Boolean(user?.lockedUntil && user.lockedUntil.getTime() > Date.now());

    if (!user || !isPasswordValid || accountLocked) {
      if (user && !accountLocked) {
        await users.recordLoginFailure(user.id, LOGIN_FAILURE_LIMIT, LOGIN_LOCK_SECONDS);
      }
      // [OBSERVABILITÉ : échec de connexion] L'audit interne conserve l'identité connue sans modifier la réponse publique.
      logAuthAudit("AUTH_FAILED", req, user?.id ?? null, 401, "invalid_credentials");
      throw new AppError(401, "invalid_credentials", "Identifiants invalides");
    }
    await users.resetLoginFailures(user.id);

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
  }), requireAuth, async (req: AuthRequest, res: Response) => {
    if (!req.userId) {
      throw new AppError(401, "missing_token", "Session manquante");
    }
    const user = await users.findById(req.userId);

    if (!user) {
      throw new AppError(404, "not_found", "Utilisateur introuvable");
    }

    res.status(200).json(toPublicUser(user));
  });

  return authRouter;
}
