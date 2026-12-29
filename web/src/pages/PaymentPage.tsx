import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createBooking,
  createBookingPayment,
  getAvailability,
  getBooking,
  getBookingPayment,
  listSpaces,
  type AvailabilitySlot,
  type Booking,
  type BookingPayment,
  type Space,
} from '../api';
import { HyperswitchCheckout } from '../components/HyperswitchCheckout';
import { RouterLink } from '../router';
import type { AuthUser } from './LoginPage';

interface PaymentPageProps {
  user: AuthUser | null;
}

function tomorrowUtcDate(): string {
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function formatPrice(amountCents: number, currency: string): string {
  return new Intl.NumberFormat('fr-MA', { style: 'currency', currency })
    .format(amountCents / 100);
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('fr-MA', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.';
}

function isSafeCheckoutUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
  } catch {
    return false;
  }
}

export function PaymentPage({ user }: PaymentPageProps) {
  const [requestedIds] = useState(() => new URLSearchParams(window.location.search));
  const requestedSpaceId = requestedIds.get('spaceId');
  const requestedBookingId = requestedIds.get('bookingId');
  const [space, setSpace] = useState<Space | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [payment, setPayment] = useState<BookingPayment | null>(null);
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [selectedDate, setSelectedDate] = useState(tomorrowUtcDate);
  const [selectedStartsAt, setSelectedStartsAt] = useState('');
  const [loading, setLoading] = useState(true);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [action, setAction] = useState<'booking' | 'payment' | 'refresh' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const idempotencyKey = useRef<string | null>(null);
  const selectedSpaceId = space?.id;
  const hasBooking = booking !== null;

  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;

    const loadPage = async () => {
      try {
        const spaces = await listSpaces();
        if (requestedBookingId) {
          const savedBooking = await getBooking(requestedBookingId);
          const savedSpace = spaces.find((item) => item.id === savedBooking.spaceId);
          if (!savedSpace) throw new Error('L’espace associé à cette réservation est introuvable.');
          const savedPayment = await getBookingPayment(savedBooking.id);
          if (!active) return;
          setSpace(savedSpace);
          setBooking(savedBooking);
          setPayment(savedPayment);
          setSlotsLoading(false);
        } else if (requestedSpaceId) {
          const selectedSpace = spaces.find((item) => item.id === requestedSpaceId);
          if (!selectedSpace) throw new Error('Cet espace est introuvable.');
          if (!active) return;
          setSpace(selectedSpace);
          setBooking(null);
          setPayment(null);
        } else {
          throw new Error('Choisis un espace depuis la page d’accueil pour commencer.');
        }
      } catch (loadError) {
        if (active) setError(errorMessage(loadError));
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadPage();
    return () => {
      active = false;
    };
  }, [userId, requestedBookingId, requestedSpaceId]);

  useEffect(() => {
    if (!userId || !selectedSpaceId || hasBooking) return;
    let active = true;

    const loadSlots = async () => {
      try {
        const result = await getAvailability(selectedSpaceId, selectedDate);
        if (active) {
          // [FIX : pureté] Le filtrage des slots passés se fait dans l'effet, pas lors du rendu.
          setSlots(
            result.filter((slot) => slot.available && Date.parse(slot.startsAt) > Date.now()),
          );
        }
      } catch (slotError) {
        if (active) setError(errorMessage(slotError));
      } finally {
        if (active) setSlotsLoading(false);
      }
    };

    void loadSlots();
    return () => {
      active = false;
    };
  }, [userId, selectedSpaceId, hasBooking, selectedDate]);

  const futureSlots = slots;
  const selectedSlot = futureSlots.find((slot) => slot.startsAt === selectedStartsAt);

  const handleCreateBooking = async () => {
    if (!space || !selectedSlot) return;
    setAction('booking');
    setError(null);
    setNotice(null);
    try {
      const created = await createBooking({
        spaceId: space.id,
        startsAt: selectedSlot.startsAt,
        endsAt: selectedSlot.endsAt,
      });
      setBooking(created);
      idempotencyKey.current = null;
      window.history.replaceState(null, '', `/payment?bookingId=${encodeURIComponent(created.id)}`);
    } catch (bookingError) {
      setError(errorMessage(bookingError));
    } finally {
      setAction(null);
    }
  };

  const handleCreatePayment = async () => {
    if (!booking || booking.status !== 'pending' || (payment && payment.status !== 'failed')) return;
    setAction('payment');
    setError(null);
    setNotice(null);
    try {
      if (payment?.status === 'failed') idempotencyKey.current = null;
      idempotencyKey.current ??= crypto.randomUUID();
      const created = await createBookingPayment(booking.id, idempotencyKey.current);
      setPayment(created);
      const hasSdkSession = Boolean(created.clientSecret && created.publishableKey && created.sdkUrl);
      if (!hasSdkSession && !created.checkoutUrl) {
        setNotice('Aucune session de paiement n’a été retournée. Vérifie que le serveur utilise PAYMENTS_MODE=hyperswitch.');
      }
    } catch (paymentError) {
      setError(errorMessage(paymentError));
    } finally {
      setAction(null);
    }
  };

  // [SÉCURITÉ : revérification serveur] sync=true interroge Hyperswitch côté serveur
  // avant de mettre à jour le statut local du paiement et de la réservation.
  const handleRefreshPayment = useCallback(async (sync = false) => {
    if (!booking) return;
    setAction('refresh');
    setError(null);
    setNotice(null);
    try {
      const current = await getBookingPayment(booking.id, { sync });
      setPayment(current);
      const refreshedBooking = await getBooking(booking.id);
      setBooking(refreshedBooking);
      setNotice(current ? `Statut du paiement : ${current.status}.` : 'Aucun paiement n’a encore été créé.');
    } catch (refreshError) {
      setError(errorMessage(refreshError));
    } finally {
      setAction(null);
    }
  }, [booking]);

  // Références stables pour éviter le démontage/remontage de l'iframe Hyperswitch.
  const handleCheckoutConfirmed = useCallback(() => {
    void handleRefreshPayment(true);
  }, [handleRefreshPayment]);

  const handleCheckoutError = useCallback((message: string) => {
    setError(message);
  }, []);

  return (
    <div className="auth-page payment-page">
      <header className="auth-header">
        <RouterLink to="/" className="navbar-brand">CoWork</RouterLink>
        <RouterLink to="/" className="auth-home-link">Retour à l’accueil</RouterLink>
      </header>

      <main className="payment-main">
        <section className="payment-card" aria-labelledby="payment-title">
          <p className="eyebrow">Réservation sécurisée</p>
          <h1 className="auth-title" id="payment-title">Réserver et payer</h1>
          <p className="auth-subtitle">
            Le tarif est calculé par le serveur. Les informations de carte sont saisies uniquement
            sur la page sécurisée du fournisseur de paiement.
          </p>

          {!user && (
            <div className="info-banner">
              Connecte-toi pour réserver un espace et accéder au paiement.
              <RouterLink to="/login" className="payment-login-link">Se connecter</RouterLink>
            </div>
          )}

          {user && loading && <p role="status">Chargement de la réservation…</p>}
          {error && <p className="error-banner" role="alert">{error}</p>}
          {notice && <p className="info-banner" role="status">{notice}</p>}

          {user && !loading && space && !booking && (
            <div className="payment-form">
              <div className="payment-summary">
                <span className="payment-summary-label">Espace</span>
                <strong>{space.name}</strong>
                <span>{formatPrice(space.hourlyRateCents, space.currency)} / heure</span>
              </div>

              <label className="auth-field" htmlFor="booking-date">
                Date
                <input
                  id="booking-date"
                  className="auth-input"
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={selectedDate}
                  onChange={(event) => {
                    setError(null);
                    setSlotsLoading(true);
                    setSelectedStartsAt('');
                    setSelectedDate(event.target.value);
                  }}
                />
              </label>

              <label className="auth-field" htmlFor="booking-slot">
                Créneau disponible
                <select
                  id="booking-slot"
                  className="auth-input"
                  value={selectedStartsAt}
                  onChange={(event) => setSelectedStartsAt(event.target.value)}
                  disabled={slotsLoading || futureSlots.length === 0}
                >
                  <option value="">
                    {slotsLoading ? 'Chargement des créneaux…' : 'Sélectionne un créneau'}
                  </option>
                  {futureSlots.map((slot) => (
                    <option value={slot.startsAt} key={slot.startsAt}>
                      {formatDateTime(slot.startsAt)} – {formatDateTime(slot.endsAt)}
                    </option>
                  ))}
                </select>
              </label>

              {!slotsLoading && futureSlots.length === 0 && (
                <p className="info-banner">Aucun créneau futur disponible à cette date.</p>
              )}

              <button
                type="button"
                className="btn-primary"
                onClick={() => { void handleCreateBooking(); }}
                disabled={!selectedSlot || action !== null}
              >
                {action === 'booking' ? 'Création de la réservation…' : 'Continuer vers le paiement'}
              </button>
            </div>
          )}

          {user && !loading && booking && space && (
            <div className="payment-form">
              <div className="payment-summary">
                <span className="payment-summary-label">Récapitulatif</span>
                <strong>{space.name}</strong>
                <span>{formatDateTime(booking.startsAt)} – {formatDateTime(booking.endsAt)}</span>
                <strong className="payment-total">{formatPrice(booking.priceCents, booking.currency)}</strong>
                <span>Statut de la réservation : {booking.status}</span>
              </div>

              {booking.status !== 'pending' && (
                <p className="info-banner">Cette réservation n’est plus en attente de paiement.</p>
              )}

              {booking.status === 'pending' && (!payment || payment.status === 'failed') && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => { void handleCreatePayment(); }}
                  disabled={action !== null}
                >
                  {action === 'payment'
                    ? 'Préparation du paiement…'
                    : payment?.status === 'failed'
                      ? 'Réessayer le paiement'
                      : 'Créer le lien de paiement sécurisé'}
                </button>
              )}

              {payment && (
                <div className="payment-status" aria-live="polite">
                  <p className={payment.status === 'succeeded' ? 'success-banner' : 'info-banner'}>
                    Statut du paiement : {payment.status}
                  </p>
                  {payment.status === 'pending' && payment.clientSecret &&
                    payment.publishableKey && payment.sdkUrl && (
                    <HyperswitchCheckout
                      publishableKey={payment.publishableKey}
                      clientSecret={payment.clientSecret}
                      sdkUrl={payment.sdkUrl}
                      returnUrl={`${window.location.origin}${window.location.pathname}?bookingId=${encodeURIComponent(booking.id)}`}
                      sandboxMode={payment.sandboxMode ?? true}
                      onConfirmed={handleCheckoutConfirmed}
                      onError={handleCheckoutError}
                    />
                  )}
                  {payment.status === 'pending' && !payment.clientSecret && !payment.checkoutUrl && (
                    <p className="info-banner">
                      Aucune session SDK ni checkout hébergé n’est disponible. Vérifie que le serveur
                      utilise PAYMENTS_MODE=hyperswitch avec la configuration sandbox.
                    </p>
                  )}
                  {!payment.clientSecret && payment.checkoutUrl && (
                    isSafeCheckoutUrl(payment.checkoutUrl) ? (
                      <a
                        className="btn-primary payment-checkout-link"
                        href={payment.checkoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Ouvrir le checkout sécurisé
                      </a>
                    ) : (
                      <p className="error-banner" role="alert">
                        Le fournisseur a retourné une URL de paiement non sécurisée.
                      </p>
                    )
                  )}
                  <button
                    type="button"
                    className="btn-secondary payment-refresh-button"
                    onClick={() => { void handleRefreshPayment(true); }}
                    disabled={action !== null}
                  >
                    {action === 'refresh' ? 'Vérification…' : 'Rafraîchir le statut'}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
