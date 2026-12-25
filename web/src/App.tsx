import { useEffect, useState } from 'react';
import { LoginPage, type AuthUser } from './pages/LoginPage';
import './styles/cowork.css';

// [FIX : URL API] En développement, le proxy Vite redirige vers localhost:3000.
// En production, VITE_API_URL (ex: https://api.cowork.example) est injecté au build.
// Les chemins relatifs fonctionnent dans les deux cas.
const API = import.meta.env.VITE_API_URL ?? '';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [csrfToken, setCsrfToken] = useState('');
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const restoreSession = async () => {
      // [FIX : borner la vérification de session pour éviter un écran bloqué]
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 5000);
      try {
        const meRes = await fetch(`${API}/auth/me`, {
          credentials: 'include',
          signal: controller.signal,
        });
        if (!meRes.ok) {
          setUser(null);
          return;
        }
        const meData = (await meRes.json()) as AuthUser;
        setUser(meData);

        const csrfRes = await fetch(`${API}/auth/csrf`, {
          credentials: 'include',
          signal: controller.signal,
        });
        if (csrfRes.ok) {
          const csrfData = (await csrfRes.json()) as { csrfToken: string };
          setCsrfToken(csrfData.csrfToken);
        }
      } catch {
        setUser(null);
      } finally {
        // [FIX : libérer le délai et toujours terminer l'état de chargement]
        window.clearTimeout(timeoutId);
        setCheckingSession(false);
      }
    };

    void restoreSession();
  }, []);

  const handleLoginSuccess = (loggedUser: AuthUser, nextCsrfToken: string) => {
    setUser(loggedUser);
    setCsrfToken(nextCsrfToken);
  };

  const handleLogout = async () => {
    let tokenToSend = csrfToken;
    if (!tokenToSend) {
      const csrfRes = await fetch(`${API}/auth/csrf`, {
        credentials: 'include',
      });
      if (csrfRes.ok) {
        const csrfData = (await csrfRes.json()) as { csrfToken: string };
        tokenToSend = csrfData.csrfToken;
      }
    }

    await fetch(`${API}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-CSRF-Token': tokenToSend,
      },
    });

    setUser(null);
    setCsrfToken('');
  };

  if (checkingSession) {
    return (
      <main className="auth-container">
        <section className="auth-card">
          <h1 className="auth-title">CoWork</h1>
          <p className="auth-subtitle">Vérification de la session...</p>
        </section>
      </main>
    );
  }

  if (!user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <main className="auth-container">
      <section className="auth-card">
        <h1 className="auth-title">CoWork</h1>

        {/* REMÉDIATION : rendu JSX standard — React échappe automatiquement tout HTML */}
        <p className="auth-subtitle">Bienvenue, {user.name || user.email}</p>

        <div
          style={{
            marginTop: '16px',
            padding: '14px',
            borderRadius: '10px',
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            textAlign: 'left',
            fontSize: '0.9rem',
          }}
        >
          <strong>Mes réservations</strong>
          <p style={{ marginTop: '6px', color: '#475569' }}>
            Rôle : {user.role} — Email : {user.email}
          </p>
        </div>

        <button
          type="button"
          className="btn-primary"
          style={{ marginTop: '18px' }}
          onClick={() => {
            void handleLogout();
          }}
        >
          Se déconnecter
        </button>
      </section>
    </main>
  );
}
