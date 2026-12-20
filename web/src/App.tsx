import { useEffect, useState } from 'react';
import { LoginPage, type AuthUser } from './pages/LoginPage';
import './styles/cowork.css';

const TOKEN_KEY = 'cowork_token';
const USER_KEY = 'cowork_user';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const saved = localStorage.getItem(USER_KEY);
    return saved ? (JSON.parse(saved) as AuthUser) : null;
  });

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return;

    fetch('http://localhost:3000/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
          setUser(null);
          return null;
        }
        return res.json() as Promise<AuthUser>;
      })
      .then((data) => {
        if (data) {
          setUser(data);
          localStorage.setItem(USER_KEY, JSON.stringify(data));
        }
      })
      .catch(() => {
        setUser(null);
      });
  }, []);

  const handleLoginSuccess = (loggedUser: AuthUser, token: string) => {
    // VULNERABILITE VOLONTAIRE (Etape 3) : JWT expose dans localStorage
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(loggedUser));
    setUser(loggedUser);
  };

  const handleLogout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
  };

  if (!user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <main className="auth-container">
      <section className="auth-card">
        <h1 className="auth-title">CoWork</h1>

        {/* VULNERABILITE VOLONTAIRE (Etape 3) : XSS stocke via dangerouslySetInnerHTML */}
        <p
          className="auth-subtitle"
          dangerouslySetInnerHTML={{ __html: `Bienvenue, ${user.name || user.email}` }}
        />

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
          onClick={handleLogout}
        >
          Se déconnecter
        </button>
      </section>
    </main>
  );
}