export const API_BASE = import.meta.env.VITE_API_URL ?? '';

export interface Space {
  id: string;
  name: string;
  kind: 'desk' | 'meeting_room';
  capacity: number;
  hourlyRateCents: number;
  currency: string;
}

export interface AvailabilitySlot {
  startsAt: string;
  endsAt: string;
  available: boolean;
}

export interface Booking {
  id: string;
  spaceId: string;
  startsAt: string;
  endsAt: string;
  priceCents: number;
  currency: string;
  status: 'pending' | 'paid' | 'cancelled';
}

export interface BookingPayment {
  id: string;
  bookingId: string;
  paymentId?: string | null;
  amountCents: number;
  currency: string;
  status: string;
  checkoutUrl: string | null;
  clientSecret?: string;
  publishableKey?: string;
  sdkUrl?: string;
  sandboxMode?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isSpace(value: unknown): value is Space {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    (value.kind === 'desk' || value.kind === 'meeting_room') &&
    typeof value.capacity === 'number' &&
    Number.isSafeInteger(value.capacity) &&
    typeof value.hourlyRateCents === 'number' &&
    Number.isSafeInteger(value.hourlyRateCents) &&
    typeof value.currency === 'string'
  );
}

function isAvailabilitySlot(value: unknown): value is AvailabilitySlot {
  if (!isRecord(value)) return false;
  return (
    typeof value.startsAt === 'string' &&
    Number.isFinite(Date.parse(value.startsAt)) &&
    typeof value.endsAt === 'string' &&
    Number.isFinite(Date.parse(value.endsAt)) &&
    typeof value.available === 'boolean'
  );
}

function isBooking(value: unknown): value is Booking {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.spaceId === 'string' &&
    typeof value.startsAt === 'string' &&
    typeof value.endsAt === 'string' &&
    typeof value.priceCents === 'number' &&
    Number.isSafeInteger(value.priceCents) &&
    typeof value.currency === 'string' &&
    (value.status === 'pending' || value.status === 'paid' || value.status === 'cancelled')
  );
}

function isBookingPayment(value: unknown): value is BookingPayment {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.bookingId === 'string' &&
    (value.paymentId === undefined || value.paymentId === null || typeof value.paymentId === 'string') &&
    typeof value.amountCents === 'number' &&
    Number.isSafeInteger(value.amountCents) &&
    typeof value.currency === 'string' &&
    typeof value.status === 'string' &&
    (typeof value.checkoutUrl === 'string' || value.checkoutUrl === null) &&
    (value.clientSecret === undefined || typeof value.clientSecret === 'string') &&
    (value.publishableKey === undefined || typeof value.publishableKey === 'string') &&
    (value.sdkUrl === undefined || typeof value.sdkUrl === 'string') &&
    (value.sandboxMode === undefined || typeof value.sandboxMode === 'boolean')
  );
}

function apiErrorMessage(data: unknown, status: number): string {
  if (isRecord(data) && isRecord(data.error) && typeof data.error.message === 'string') {
    return data.error.message;
  }
  return `La requête a échoué (${status}).`;
}

async function readApiJson(response: Response): Promise<unknown> {
  const data: unknown = await response.json();
  if (!response.ok) throw new Error(apiErrorMessage(data, response.status));
  return data;
}

async function apiJson(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
  });
  return readApiJson(response);
}

// [SÉCURITÉ : protection CSRF] Obtient un nouveau jeton avant toute mutation protégée.
export async function fetchCsrfToken(): Promise<string> {
  const response = await fetch(`${API_BASE}/auth/csrf`, { credentials: 'include' });
  if (!response.ok) throw new Error("Impossible d'obtenir le jeton CSRF.");
  const data: unknown = await response.json();
  if (
    typeof data !== 'object' ||
    data === null ||
    !('csrfToken' in data) ||
    typeof data.csrfToken !== 'string' ||
    !data.csrfToken
  ) throw new Error('Le serveur n’a pas retourné de jeton CSRF valide.');
  return data.csrfToken;
}

export async function listSpaces(): Promise<Space[]> {
  const data = await apiJson('/spaces');
  if (!Array.isArray(data) || !data.every(isSpace)) {
    throw new Error('Le serveur a retourné une liste d’espaces invalide.');
  }
  return data;
}

export async function getAvailability(spaceId: string, date: string): Promise<AvailabilitySlot[]> {
  const params = new URLSearchParams({ date });
  const data = await apiJson(`/spaces/${encodeURIComponent(spaceId)}/availability?${params}`);
  if (!Array.isArray(data) || !data.every(isAvailabilitySlot)) {
    throw new Error('Le serveur a retourné des créneaux invalides.');
  }
  return data;
}

export async function getBooking(bookingId: string): Promise<Booking> {
  const data = await apiJson(`/bookings/${encodeURIComponent(bookingId)}`);
  if (!isBooking(data)) throw new Error('Le serveur a retourné une réservation invalide.');
  return data;
}

export async function createBooking(input: {
  spaceId: string;
  startsAt: string;
  endsAt: string;
}): Promise<Booking> {
  const csrfToken = await fetchCsrfToken();
  const data = await apiJson('/bookings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify(input),
  });
  if (!isBooking(data)) throw new Error('Le serveur a retourné une réservation invalide.');
  return data;
}

export async function createBookingPayment(
  bookingId: string,
  idempotencyKey: string,
): Promise<BookingPayment> {
  const csrfToken = await fetchCsrfToken();
  const data = await apiJson(`/bookings/${encodeURIComponent(bookingId)}/payment`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
      'Idempotency-Key': idempotencyKey,
    },
    body: '{}',
  });
  if (!isBookingPayment(data)) throw new Error('Le serveur a retourné un paiement invalide.');
  return data;
}

export async function getBookingPayment(
  bookingId: string,
  options?: { sync?: boolean },
): Promise<BookingPayment | null> {
  const query = options?.sync ? '?sync=true' : '';
  const response = await fetch(
    `${API_BASE}/bookings/${encodeURIComponent(bookingId)}/payment${query}`,
    { credentials: 'include' },
  );
  if (response.status === 404) return null;
  const data = await readApiJson(response);
  if (!isBookingPayment(data)) throw new Error('Le serveur a retourné un paiement invalide.');
  return data;
}
