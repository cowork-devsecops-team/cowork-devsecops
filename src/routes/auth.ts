import { Router, Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { config } from "../config";
import { db, UserRow } from "../db";
import { AppError } from "../middleware/errors";
import { requireAuth, AuthRequest } from "../middleware/requireAuth";

export const authRouter = Router();

authRouter.post("/register", (req: Request, res: Response, next: NextFunction) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = String(body.email ?? "");
  const password = String(body.password ?? "");
  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : null;

  const newUser = {
    id: crypto.randomUUID(),
    email,
    name,
    password,
    role: "user" as const,
  };

  try {
    db.prepare(
      "INSERT INTO users (id, email, name, password, role) VALUES (?, ?, ?, ?, ?)"
    ).run(newUser.id, newUser.email, newUser.name, newUser.password, newUser.role);
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      err.code === "SQLITE_CONSTRAINT_UNIQUE"
    ) {
      next(new AppError(409, "email_exists", "Un compte existe déjà avec cet email"));
      return;
    }
    next(err);
    return;
  }

  res.status(201).json({
    id: newUser.id,
    email: newUser.email,
    ...(newUser.name !== null ? { name: newUser.name } : {}),
    role: newUser.role,
  });
});

authRouter.post("/login", (req: Request, res: Response, next: NextFunction) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = String(body.email ?? "");
  const password = String(body.password ?? "");

  // VULNERABILITE VOLONTAIRE (Etape 2) : Injection SQL par interpolation directe
  const query = `SELECT id, email, name, role FROM users WHERE email = '${email}' AND password = '${password}'`;
  const user = db.prepare(query).get() as Omit<UserRow, "password"> | undefined;

  if (!user) {
    next(new AppError(401, "invalid_credentials", "Identifiants invalides"));
    return;
  }

  const token = jwt.sign(
    { sub: user.id, role: user.role },
    config.jwtSecret,
    { algorithm: "HS256", expiresIn: "1h" }
  );

  res.status(200).json({
    token,
    user: {
      id: user.id,
      email: user.email,
      ...(user.name !== null ? { name: user.name } : {}),
      role: user.role,
    },
  });
});

authRouter.get("/me", requireAuth, (req: AuthRequest, res: Response, next: NextFunction) => {
  const user = db
    .prepare("SELECT id, email, name, role FROM users WHERE id = ?")
    .get(req.userId) as Omit<UserRow, "password"> | undefined;

  if (!user) {
    next(new AppError(404, "not_found", "Utilisateur introuvable"));
    return;
  }

  res.status(200).json({
    id: user.id,
    email: user.email,
    ...(user.name !== null ? { name: user.name } : {}),
    role: user.role,
  });
});
