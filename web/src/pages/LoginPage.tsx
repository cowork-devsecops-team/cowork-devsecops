import React, { useState } from 'react';
import { API_BASE } from '../api';
import { useRouter, RouterLink } from '../router';

// [FIX : URL API] Chemin relatif → proxy Vite en dev, VITE_API_URL en prod.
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
  const { route, navigate } = useRouter();
  const mode = route === 'register' ? 'register' : 'login';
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
      const csrfRes = await fetch(`${API_BASE}/auth/csrf`, {
        credentials: 'include',
      });
      const csrfData = (await csrfRes.json()) as { csrfToken?: string };
      if (!csrfRes.ok || !csrfData.csrfToken) {
        setError('Impossible de valider la protection de la requête.');
        return;
      }

      const res = await fetch(`${API_BASE}${endpoint}`, {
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
        setName('');
        setPassword('');
        setSuccess('Compte créé. Tu peux maintenant te connecter.');
        navigate('/login');
        return;
      }

      if (data.user && data.csrfToken) {
        onLoginSuccess(data.user, data.csrfToken);
        navigate('/');
      }
    } catch {
      setError('Impossible de joindre le serveur CoWork.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page" lang="fr">
      <header className="auth-header">
        <RouterLink to="/" className="navbar-brand">CoWork</RouterLink>
        <RouterLink to="/" className="auth-home-link">Back to Home</RouterLink>
      </header>
      <main className="auth-container">
        <section className="auth-card" aria-labelledby="auth-title">
          <RouterLink to="/" className="auth-brand-link">
            <h1 className="auth-title" id="auth-title">CoWork</h1>
          </RouterLink>
          <p className="auth-subtitle">
            {mode === 'login'
              ? 'Connecte-toi pour voir tes réservations.'
              : 'Crée ton compte CoWork.'}
          </p>

          <form className="auth-form" onSubmit={(e) => { void handleSubmit(e); }}>
            {mode === 'register' && (
              <label className="auth-field">
                <span>Nom complet (optionnel)</span>
                <input
                  type="text"
                  className="auth-input"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={100}
                />
              </label>
            )}
            <label className="auth-field">
              <span>Email</span>
              <input
                type="email"
                className="auth-input"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label className="auth-field">
              <span>Mot de passe</span>
              <input
                type="password"
                className="auth-input"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={mode === 'register' ? 12 : 1}
                required
              />
            </label>

            {error && <div className="error-banner" role="alert">{error}</div>}

            {success && (
              <div className="success-banner" role="status">{success}</div>
            )}

            <button type="submit" className="btn-primary" disabled={loading}>
              {loading
                ? 'Chargement...'
                : mode === 'login'
                  ? 'Se connecter'
                  : 'Créer un compte'}
            </button>
          </form>

          <p className="auth-switch">
            {mode === 'login' ? 'Pas encore de compte ? ' : 'Déjà inscrit ? '}
            <RouterLink
              to={mode === 'login' ? '/register' : '/login'}
              className="btn-link-emerald"
              onClick={() => {
                setError(null);
                setSuccess(null);
              }}
            >
              {mode === 'login' ? 'Créer un compte' : 'Se connecter'}
            </RouterLink>
          </p>
        </section>
      </main>
      <footer className="footer">CoWork · Démo / sandbox</footer>
    </div>
  );
};
