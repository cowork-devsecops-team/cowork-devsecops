import React, { useState } from 'react';

// [FIX : URL API] Chemin relatif → proxy Vite en dev, VITE_API_URL en prod.
const API = import.meta.env.VITE_API_URL ?? '';

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  role: string;
}

interface LoginPageProps {
  onLoginSuccess: (user: AuthUser, csrfToken: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
    const payload =
      mode === 'register'
        ? { email, password, ...(name.trim() ? { name: name.trim() } : {}) }
        : { email, password };

    try {
      // [SÉCURITÉ : protection CSRF] Obtient un jeton lié au cookie avant toute mutation d'authentification.
      const csrfRes = await fetch(`${API}/auth/csrf`, {
        credentials: 'include',
      });
      const csrfData = (await csrfRes.json()) as { csrfToken?: string };
      if (!csrfRes.ok || !csrfData.csrfToken) {
        setError('Impossible de valider la protection de la requête.');
        return;
      }

      const res = await fetch(`${API}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfData.csrfToken,
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        user?: AuthUser;
        csrfToken?: string;
        error?: string | { message?: string };
      };

      if (!res.ok) {
        const message =
          typeof data.error === 'string'
            ? data.error
            : data.error?.message || 'Une erreur est survenue.';
        setError(message);
        return;
      }

      if (mode === 'register') {
        setMode('login');
        setName('');
        setPassword('');
        setSuccess('Compte créé. Tu peux maintenant te connecter.');
        return;
      }

      if (data.user && data.csrfToken) {
        onLoginSuccess(data.user, data.csrfToken);
      }
    } catch {
      setError('Impossible de joindre le serveur CoWork.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-container">
      <section className="auth-card">
        <h1 className="auth-title">CoWork</h1>
        <p className="auth-subtitle">
          {mode === 'login'
            ? 'Connecte-toi pour voir tes réservations.'
            : 'Crée ton compte CoWork.'}
        </p>

        <form className="auth-form" onSubmit={(e) => { void handleSubmit(e); }}>
          {mode === 'register' && (
            <input
              type="text"
              className="auth-input"
              placeholder="Nom complet (optionnel)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
            />
          )}
          <input
            type="email"
            className="auth-input"
            placeholder="test@cowork.ma"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            type="password"
            className="auth-input"
            placeholder="Mot de passe"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={mode === 'register' ? 12 : 1}
            required
          />

          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div
              className="error-banner"
              style={{ background: '#ECFDF5', color: '#065F46' }}
              role="status"
            >
              {success}
            </div>
          )}

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading
              ? 'Chargement...'
              : mode === 'login'
                ? 'Se connecter'
                : 'Créer un compte'}
          </button>
        </form>

        <p style={{ marginTop: '18px', textAlign: 'center', fontSize: '0.9rem' }}>
          {mode === 'login' ? 'Pas encore de compte ? ' : 'Déjà inscrit ? '}
          <button
            type="button"
            className="btn-link-emerald"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError(null);
              setSuccess(null);
            }}
          >
            {mode === 'login' ? 'Créer un compte' : 'Se connecter'}
          </button>
        </p>
      </section>
    </main>
  );
};
