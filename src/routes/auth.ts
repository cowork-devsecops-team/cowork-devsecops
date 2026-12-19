import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { config } from '../config';
import { requireAuth, AuthRequest, AuthRole } from '../middleware/requireAuth';

export const authRouter = Router();

// Stockage en mémoire temporaire pour l'Étape 1 (sera remplacé par SQL en Étape 2)
export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: AuthRole;
}

const users: UserRecord[] = [
  {
    id: crypto.randomUUID(),
    email: 'test@cowork.ma',
    passwordHash: bcrypt.hashSync('Password123!', 10),
    role: 'user',
  },
];

// Hash factice généré au démarrage (aucun secret en dur) pour éviter l'énumération par temps de réponse
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 10);

authRouter.post('/register', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const { email, password } = body;

  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    res.status(400).json({ error: 'Email et mot de passe requis' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const exists = users.find((u) => u.email === normalizedEmail);
  if (exists) {
    res.status(409).json({ error: 'Un compte existe déjà avec cet email' });
    return;
  }

  const newUser: UserRecord = {
    id: crypto.randomUUID(),
    email: normalizedEmail,
    passwordHash: await bcrypt.hash(password, 10),
    role: 'user',
  };
  users.push(newUser);

  res.status(201).json({ id: newUser.id, email: newUser.email, role: newUser.role });
});

authRouter.post('/login', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const { email, password } = body;

  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    res.status(400).json({ error: 'Email et mot de passe requis' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = users.find((u) => u.email === normalizedEmail);

  // REMÉDIATION : comparaison bcrypt systématique + message d'erreur identique (anti-énumération)
  const hashToCompare = user ? user.passwordHash : DUMMY_PASSWORD_HASH;
  const isPasswordValid = await bcrypt.compare(password, hashToCompare);

  if (!user || !isPasswordValid) {
    res.status(401).json({ error: 'Identifiants invalides' });
    return;
  }

  const token = jwt.sign(
    { sub: user.id, role: user.role },
    config.jwtSecret,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  res.status(200).json({
    token,
    user: { id: user.id, email: user.email, role: user.role },
  });
});

authRouter.get('/me', requireAuth, (req: AuthRequest, res: Response) => {
  const user = users.find((u) => u.id === req.userId);
  if (!user) {
    res.status(404).json({ error: 'Utilisateur introuvable' });
    return;
  }
  res.json({ id: user.id, email: user.email, role: user.role });
});