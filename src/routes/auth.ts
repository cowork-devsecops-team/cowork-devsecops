import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { config } from "../config";
import { db, UserRow } from "../db";
import { AppError } from "../middleware/errors";
import { requireAuth, AuthRequest } from "../middleware/requireAuth";
import { loginSchema, registerSchema } from "../schemas/auth";

export const authRouter = Router();

const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString("hex"), 10);

function toPublicUser(user: Pick<UserRow, "id" | "email" | "name" | "role">) {
  return {
    id: user.id,
    email: user.email,
    ...(user.name !== null ? { name: user.name } : {}),
    role: user.role,
  };
}

authRouter.post("/register", async (req: Request, res: Response) => {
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

authRouter.post("/login", async (req: Request, res: Response) => {
  const { email, password } = loginSchema.parse(req.body ?? {});

  const user = db
    .prepare(
      "SELECT id, email, name, password_hash AS passwordHash, role FROM users WHERE email = ?"
    )
    .get(email) as UserRow | undefined;

  const hashToCompare = user ? user.passwordHash : DUMMY_PASSWORD_HASH;
  const isPasswordValid = await bcrypt.compare(password, hashToCompare);

  if (!user || !isPasswordValid) {
    throw new AppError(401, "invalid_credentials", "Identifiants invalides");
  }

  const token = jwt.sign(
    { sub: user.id, role: user.role },
    config.jwtSecret,
    { algorithm: "HS256", expiresIn: "1h" }
  );

  res.status(200).json({
    token,
    user: toPublicUser(user),
  });
});

authRouter.get("/me", requireAuth, (req: AuthRequest, res: Response) => {
  const user = db
    .prepare("SELECT id, email, name, role FROM users WHERE id = ?")
    .get(req.userId) as Omit<UserRow, "passwordHash"> | undefined;

  if (!user) {
    throw new AppError(404, "not_found", "Utilisateur introuvable");
  }

  res.status(200).json(toPublicUser(user));
});