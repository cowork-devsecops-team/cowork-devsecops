import { useEffect, useRef, useState } from 'react';

interface HyperswitchElements {
  create(type: 'payment', options?: Record<string, unknown>): {
    mount(selector: string | HTMLElement): void;
    unmount(): void;
  };
}

interface HyperswitchInstance {
  elements(options: { clientSecret: string }): HyperswitchElements;
  confirmPayment(options: {
    elements: HyperswitchElements;
    confirmParams: { return_url: string };
    redirect?: 'if_required' | 'always';
  }): Promise<{
    error?: { message?: string; type?: string };
    paymentIntent?: { status?: string };
  }>;
}

declare global {
  interface Window {
    Hyper?: (publishableKey: string) => HyperswitchInstance;
  }
}

export interface HyperswitchCheckoutProps {
  publishableKey: string;
  clientSecret: string;
  sdkUrl: string;
  returnUrl: string;
  sandboxMode?: boolean;
  onConfirmed?: () => void;
  onError?: (message: string) => void;
}

function isAllowedSdkUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
    return parsed.pathname.endsWith('/HyperLoader.js') &&
      (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && isLoopback));
  } catch {
    return false;
  }
}

function loadHyperScript(sdkUrl: string): Promise<void> {
  if (window.Hyper) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-hyperswitch-sdk="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Impossible de charger le SDK Hyperswitch.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = sdkUrl;
    script.async = true;
    script.dataset.hyperswitchSdk = 'true';
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener('error', () => reject(new Error('Impossible de charger le SDK Hyperswitch.')), { once: true });
    document.head.appendChild(script);
  });
}

// [SÉCURITÉ : iframe SDK web Hyperswitch (SAQ A)]
// Les champs de carte sont rendus uniquement dans l'iframe du SDK (port 9050 en local).
// Aucun numéro complet de carte ne transite par le backend CoWork ni par sa base PostgreSQL.
export function HyperswitchCheckout({
  publishableKey,
  clientSecret,
  sdkUrl,
  returnUrl,
  sandboxMode = true,
  onConfirmed,
  onError,
}: HyperswitchCheckoutProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hyperRef = useRef<HyperswitchInstance | null>(null);
  const elementsRef = useRef<HyperswitchElements | null>(null);
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let unmountElement: (() => void) | null = null;

    const mountSdk = async () => {
      try {
        if (!isAllowedSdkUrl(sdkUrl)) {
          throw new Error('URL du SDK Hyperswitch non autorisée.');
        }
        await loadHyperScript(sdkUrl);
        if (!active || !containerRef.current || !window.Hyper) return;
        const hyper = window.Hyper(publishableKey);
        const elements = hyper.elements({ clientSecret });
        const paymentElement = elements.create('payment');
        paymentElement.mount(containerRef.current);
        hyperRef.current = hyper;
        elementsRef.current = elements;
        unmountElement = () => paymentElement.unmount();
        setReady(true);
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Erreur d’initialisation du SDK de paiement.';
        setLocalError(msg);
        onError?.(msg);
      }
    };

    void mountSdk();
    return () => {
      active = false;
      unmountElement?.();
    };
  }, [publishableKey, clientSecret, sdkUrl, onError]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!hyperRef.current || !elementsRef.current) return;
    setSubmitting(true);
    setLocalError(null);
    try {
      const result = await hyperRef.current.confirmPayment({
        elements: elementsRef.current,
        confirmParams: { return_url: returnUrl },
        redirect: 'if_required',
      });
      if (result.error) {
        const msg = result.error.message ?? 'Le paiement a été refusé.';
        setLocalError(msg);
        onError?.(msg);
        return;
      }
      // Ne valide jamais la réservation côté client : demande une vérification serveur (?sync=true).
      onConfirmed?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la confirmation du paiement.';
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="hyperswitch-checkout" onSubmit={(event) => { void handleSubmit(event); }}>
      {sandboxMode && (
        <p className="sandbox-banner" role="note">
          <strong>Mode Test / Sandbox</strong> — Aucune donnée bancaire réelle ne doit être saisie.
          Utilise uniquement les cartes de test Hyperswitch.
        </p>
      )}
      <div ref={containerRef} id="hyperswitch-payment-element" aria-label="Formulaire sécurisé Hyperswitch" />
      {localError && <p className="error-banner" role="alert">{localError}</p>}
      <button type="submit" className="btn-primary" disabled={!ready || submitting}>
        {submitting ? 'Confirmation en cours…' : 'Confirmer le paiement (Sandbox)'}
      </button>
    </form>
  );
}
