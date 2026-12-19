import { useState } from 'react';
import { LoginPage } from './pages/LoginPage';
import './styles/cowork.css';

interface User {
  id: string;
  email: string;
  role: string;
}

export function App() {
  const [user, setUser] = useState<User | null>(null);

  if (!user) {
    return (
      <LoginPage
        onLoginSuccess={(loggedUser) => {
          setUser(loggedUser);
        }}
      />
    );
  }

  return (
    <main className="dashboard-container">
      <header className="dashboard-header">
        <div>
          <h1 className="auth-title">Mes réservations</h1>
          <p className="auth-subtitle" style={{ marginBottom: 0 }}>
            Connecté en tant que {user.email}
          </p>
        </div>
        <button className="btn-link-emerald" onClick={() => setUser(null)}>
          Déconnexion
        </button>
      </header>

      <article className="reservation-card">
        <strong>Salle Atlas — Open Space</strong>
        <span style={{ color: '#6B7280', fontSize: '0.9rem' }}>
          Exemple d'écran post-connexion (sera relié au Rôle B)
        </span>
        <button className="btn-primary" style={{ maxWidth: '220px' }}>
          Afficher le QR code
        </button>
      </article>
    </main>
  );
}

export default App;