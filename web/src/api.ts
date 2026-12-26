export const API_BASE = import.meta.env.VITE_API_URL ?? '';

export interface Space {
  id: string;
  name: string;
  kind: 'desk' | 'meeting_room';
  capacity: number;
  hourlyRateCents: number;
  currency: string;
}

// [SÉCURITÉ : protection CSRF] Obtient un nouveau jeton avant toute mutation protégée.
export async function fetchCsrfToken(): Promise<string> {
  const response = await fetch(`${API_BASE}/auth/csrf`, { credentials: 'include' });
  if (!response.ok) throw new Error('Impossible de valider la protection de la requête.');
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
