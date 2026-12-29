import { useEffect, useRef, useState } from 'react';
import { HomePage } from './pages/HomePage';
import { LoginPage, type AuthUser } from './pages/LoginPage';
import { PaymentPage } from './pages/PaymentPage';
import { API_BASE, fetchCsrfToken } from './api';
import { RouterLink, RouterProvider, useRouter } from './router';
import './styles/cowork.css';

function AppRoutes() {
  const { route } = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [csrfToken, setCsrfToken] = useState('');
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const sessionGeneration = useRef(0);

  // [FIX : session publique] Une session absente ou indisponible laisse le visiteur en mode invité.
  useEffect(() => {
    const generation = sessionGeneration.current;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);

    const restoreSession = async () => {
      try {
        const response = await fetch(`${API_BASE}/auth/me`, {
          credentials: 'include',
          signal: controller.signal,
        });
        if (!response.ok) return;

        const currentUser = (await response.json()) as AuthUser;
        if (generation !== sessionGeneration.current) return;
        setUser(currentUser);

        const csrfResponse = await fetch(`${API_BASE}/auth/csrf`, {
          credentials: 'include',
          signal: controller.signal,
        });
        if (!csrfResponse.ok) return;
        const csrfData = (await csrfResponse.json()) as { csrfToken: string };
        if (generation === sessionGeneration.current) setCsrfToken(csrfData.csrfToken);
      } catch {
        if (generation === sessionGeneration.current) {
          setUser(null);
          setCsrfToken('');
        }
      } finally {
        window.clearTimeout(timeoutId);
      }
    };

    void restoreSession();
    return () => {
      controller.abort();
      window.clearTimeout(timeoutId);
    };
  }, []);

  const handleLoginSuccess = (loggedUser: AuthUser, nextCsrfToken: string) => {
    sessionGeneration.current += 1;
    setUser(loggedUser);
    setCsrfToken(nextCsrfToken);
  };

  const handleLogout = async () => {
    setLogoutError(null);
    try {
      const token = csrfToken || await fetchCsrfToken();
      const response = await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': token },
      });
      if (!response.ok) throw new Error('La déconnexion a échoué. Réessayez.');
      sessionGeneration.current += 1;
      setUser(null);
      setCsrfToken('');
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'La déconnexion a échoué.');
    }
  };

  if (route === 'home') {
    return (
      <HomePage
        user={user}
        onLogout={() => { void handleLogout(); }}
        logoutError={logoutError}
      />
    );
  }
  if (route === 'login' || route === 'register') {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }
  if (route === 'payment') {
    return <PaymentPage user={user} />;
  }

  return (
    <main className="error-page">
      <p className="error-page-code" aria-hidden="true">404</p>
      <h1 className="error-page-title">Page not found</h1>
      <p className="error-page-desc">The page you requested does not exist.</p>
      <RouterLink to="/" className="btn-primary error-home-link">Back to Home</RouterLink>
    </main>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <AppRoutes />
    </RouterProvider>
  );
}
