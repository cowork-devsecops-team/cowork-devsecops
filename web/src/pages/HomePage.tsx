import { useEffect, useState } from 'react';
import { API_BASE, type Space } from '../api';
import { RouterLink } from '../router';
import type { AuthUser } from './LoginPage';

interface HomePageProps {
  user: AuthUser | null;
  onLogout: () => void;
  logoutError: string | null;
}

type SpacesState = 'loading' | 'ready' | 'empty' | 'unavailable';

function formatRate(space: Space) {
  return new Intl.NumberFormat('en-MA', {
    style: 'currency',
    currency: space.currency,
  }).format(space.hourlyRateCents / 100);
}

function isSpace(value: unknown): value is Space {
  if (typeof value !== 'object' || value === null) return false;
  const space = value as Record<string, unknown>;
  if (
    typeof space.id !== 'string' ||
    typeof space.name !== 'string' ||
    (space.kind !== 'desk' && space.kind !== 'meeting_room') ||
    typeof space.capacity !== 'number' ||
    !Number.isSafeInteger(space.capacity) ||
    typeof space.hourlyRateCents !== 'number' ||
    !Number.isSafeInteger(space.hourlyRateCents) ||
    typeof space.currency !== 'string'
  ) return false;
  try {
    new Intl.NumberFormat('en-MA', { style: 'currency', currency: space.currency });
    return true;
  } catch {
    return false;
  }
}

export function HomePage({ user, onLogout, logoutError }: HomePageProps) {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [spacesState, setSpacesState] = useState<SpacesState>('loading');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // [FIX : espaces publics] La liste suit le contrat public et échoue sans bloquer l'accueil.
  useEffect(() => {
    const controller = new AbortController();
    const loadSpaces = async () => {
      try {
        const response = await fetch(`${API_BASE}/spaces`, {
          credentials: 'include',
          signal: controller.signal,
        });
        if (!response.ok) {
          setSpacesState('unavailable');
          return;
        }
        const result: unknown = await response.json();
        if (!Array.isArray(result) || !result.every(isSpace)) {
          setSpacesState('unavailable');
          return;
        }
        setSpaces(result);
        setSpacesState(result.length ? 'ready' : 'empty');
      } catch {
        if (!controller.signal.aborted) setSpacesState('unavailable');
      }
    };

    void loadSpaces();
    return () => controller.abort();
  }, []);

  const closeMenu = () => setMobileMenuOpen(false);

  return (
    <div className="page-shell home-page">
      <header className="home-header">
        <nav className="home-nav" aria-label="Main navigation">
          <RouterLink to="/" className="home-brand" aria-label="CoWork home">
            <span className="brand-symbol" aria-hidden="true">C</span>
            <span>CoWork</span>
          </RouterLink>
          <button
            type="button"
            className="mobile-menu-toggle"
            aria-expanded={mobileMenuOpen}
            aria-controls="home-navigation"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
          <div
            className={`home-nav-content${mobileMenuOpen ? ' is-open' : ''}`}
            id="home-navigation"
          >
            <div className="home-nav-links">
              <RouterLink to="/#spaces" className="nav-link" onClick={closeMenu}>Spaces</RouterLink>
              <RouterLink to="/#how-it-works" className="nav-link" onClick={closeMenu}>How it works</RouterLink>
            </div>
            <div className="home-nav-actions">
              {user ? (
                <>
                  <span className="user-indicator" title={user.email}>
                    <span className="user-indicator-dot" aria-hidden="true" />
                    Signed in as {user.name || user.email}
                  </span>
                  <button type="button" className="nav-link signout-link" onClick={() => { closeMenu(); onLogout(); }}>
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <RouterLink to="/login" className="nav-link" onClick={closeMenu}>Log in</RouterLink>
                  <RouterLink to="/register" className="btn-primary nav-cta" onClick={closeMenu}>
                    Create account
                  </RouterLink>
                </>
              )}
            </div>
          </div>
        </nav>
      </header>

      <main>
        <section className="home-hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow"><span aria-hidden="true" /> A calmer way to work together</p>
            <h1 id="hero-title">Find your space.<br /><span>Make it a good workday.</span></h1>
            <p className="hero-description">
              Discover welcoming desks and meeting rooms, reserve the right workspace,
              and get on with your best work.
            </p>
            <div className="hero-actions">
              <RouterLink to="#spaces" className="btn-primary hero-primary">Explore spaces <span aria-hidden="true">→</span></RouterLink>
              <RouterLink to={user ? '#spaces' : '/register'} className="btn-secondary hero-secondary">
                {user ? 'View spaces' : 'Create account'}
              </RouterLink>
            </div>
            {logoutError && <p className="error-banner home-logout-error" role="alert">{logoutError}</p>}
            <p className="hero-note"><span aria-hidden="true">✓</span> Flexible spaces, with clear pricing before you book</p>
          </div>

          <div className="hero-visual" role="img" aria-label="Illustration of a workspace booking preview">
            <div className="preview-orbit orbit-one" aria-hidden="true" />
            <div className="preview-orbit orbit-two" aria-hidden="true" />
            <div className="preview-card">
              <div className="preview-card-top">
                <div>
                  <span className="preview-label">YOUR NEXT WORKDAY</span>
                  <h2>A place to focus</h2>
                </div>
                <span className="preview-status"><span /> Available</span>
              </div>
              <div className="preview-room">
                <div className="room-window"><span /><span /><span /></div>
                <div className="room-desk"><span /><span /></div>
                <div className="room-plant"><span /><span /><span /></div>
                <div className="room-chair" />
              </div>
              <div className="preview-card-bottom">
                <div>
                  <strong>Thoughtful spaces</strong>
                  <span>Pick a desk or meet together</span>
                </div>
                <span className="preview-arrow" aria-hidden="true">↗</span>
              </div>
            </div>
            <div className="preview-note">
              <span className="preview-note-icon" aria-hidden="true">✓</span>
              <span><strong>Ready when you are</strong><small>Simple, secure booking</small></span>
            </div>
          </div>
        </section>

        <section className="spaces-section" id="spaces" aria-labelledby="spaces-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">A space for every kind of day</p>
              <h2 id="spaces-title">Find your place to work</h2>
            </div>
            <p>Browse a preview of our workspaces. Live availability is provided by the CoWork API.</p>
          </div>
          {spacesState === 'loading' && (
            <div className="spaces-grid" aria-label="Loading spaces" aria-busy="true">
              {[1, 2].map((item) => (
                <div className="space-card space-skeleton" key={item}>
                  <span /><span /><span />
                </div>
              ))}
            </div>
          )}
          {spacesState === 'ready' && (
            <div className="spaces-grid">
              {spaces.map((space) => (
                <article className="space-card" key={space.id}>
                  <div className={`space-illustration ${space.kind}`} aria-hidden="true">
                    <span className="space-window" />
                    <span className="space-furniture" />
                    <span className="space-plant" />
                  </div>
                  <div className="space-card-body">
                    <div className="space-heading">
                      <div>
                        <p className="space-kind">{space.kind === 'desk' ? 'FOCUS SPACE' : 'MEETING ROOM'}</p>
                        <h3>{space.name}</h3>
                      </div>
                      <span className="capacity-badge">{space.capacity} {space.capacity === 1 ? 'person' : 'people'}</span>
                    </div>
                    <div className="space-card-bottom">
                      <span className="space-rate">{formatRate(space)} <small>/ hour</small></span>
                      <RouterLink
                        to={user ? `/payment?spaceId=${encodeURIComponent(space.id)}` : '/login'}
                        className="space-action"
                      >
                        {user ? 'Book and pay' : 'Log in to book'} <span aria-hidden="true">→</span>
                      </RouterLink>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
          {spacesState === 'empty' && (
            <div className="spaces-message" role="status">
              <span className="spaces-message-icon" aria-hidden="true">⌂</span>
              <h3>New spaces are on the way</h3>
              <p>There are no spaces to show right now. Please check back soon.</p>
            </div>
          )}
          {spacesState === 'unavailable' && (
            <div className="spaces-message" role="status">
              <span className="spaces-message-icon" aria-hidden="true">↻</span>
              <h3>Live spaces are temporarily unavailable</h3>
              <p>
                Connect the CoWork API to browse live spaces, or sign in and try again later.
                The public catalogue will return as soon as the service is available.
              </p>
              <RouterLink to="/login" className="spaces-login-link">Log in</RouterLink>
            </div>
          )}
        </section>

        <section className="steps-section" id="how-it-works" aria-labelledby="steps-title">
          <div className="section-heading steps-heading">
            <div>
              <p className="eyebrow">Simple from start to finish</p>
              <h2 id="steps-title">How it works</h2>
            </div>
            <p>Three clear steps from finding a desk to arriving at your space.</p>
          </div>
          <div className="steps-grid">
            <article className="step-card">
              <span className="step-number">01</span>
              <span className="step-icon" aria-hidden="true">⌕</span>
              <h3>Reserve a workspace</h3>
              <p>Choose a desk or meeting room that fits your workday.</p>
            </article>
            <article className="step-card">
              <span className="step-number">02</span>
              <span className="step-icon" aria-hidden="true">↗</span>
              <h3>Pay securely in sandbox</h3>
              <p>Review the server-calculated price and complete a demo payment.</p>
            </article>
            <article className="step-card">
              <span className="step-number">03</span>
              <span className="step-icon" aria-hidden="true">⌁</span>
              <h3>Access with your signed QR pass</h3>
              <p>Show your signed pass at the door; each pass is verified for use.</p>
            </article>
          </div>
        </section>

        <section className="trust-strip" aria-label="Security and trust">
          <div className="trust-intro">
            <p className="eyebrow">Built with care</p>
            <h2>Work comfortably.<br />Book with confidence.</h2>
          </div>
          <div className="trust-point"><span aria-hidden="true">◈</span><p><strong>Role-based access</strong><small>Access is checked by the service</small></p></div>
          <div className="trust-point"><span aria-hidden="true">✓</span><p><strong>Server-verified pricing</strong><small>Prices are calculated by CoWork</small></p></div>
          <div className="trust-point"><span aria-hidden="true">⌁</span><p><strong>Sandbox payments</strong><small>Demo transactions only</small></p></div>
          <div className="trust-point"><span aria-hidden="true">◇</span><p><strong>Signed, single-use QR</strong><small>Passes are verified at entry</small></p></div>
        </section>
      </main>

      <footer className="home-footer">
        <div className="footer-main">
          <RouterLink to="/" className="home-brand footer-brand">
            <span className="brand-symbol" aria-hidden="true">C</span><span>CoWork</span>
          </RouterLink>
          <nav className="footer-links" aria-label="Footer navigation">
            <RouterLink to="/">Home</RouterLink>
            <RouterLink to="/#spaces">Spaces</RouterLink>
            <RouterLink to="/#how-it-works">How it works</RouterLink>
            <RouterLink to="/login">Log in</RouterLink>
            <RouterLink to="/register">Create account</RouterLink>
          </nav>
          <p className="sandbox-notice">CoWork is a demo. Payments run in sandbox mode.</p>
        </div>
        <div className="footer-bottom"><span>© CoWork</span><span>Made for better workdays</span></div>
      </footer>
    </div>
  );
}
