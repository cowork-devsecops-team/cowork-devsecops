import { AppError } from "../middleware/errors";
import { isSafeHyperswitchBaseUrl, isSafePaymentsReturnUrl } from "../config";
import { z } from "zod";

export interface PaymentLinkRequest {
  paymentId: string;
  amountCents: number;
  currency: string;
  returnUrl?: string;
}

export interface PaymentLinkResult {
  paymentId: string;
  checkoutUrl: string | null;
}

export interface PaymentGateway {
  readonly available: boolean;
  createPaymentLink(input: PaymentLinkRequest): Promise<PaymentLinkResult>;
}

// [SÉCURITÉ : mode désactivé] Une configuration absente ne produit jamais un paiement réussi.
export class DisabledPaymentGateway implements PaymentGateway {
  readonly available = false;

  async createPaymentLink(): Promise<PaymentLinkResult> {
    throw new AppError(503, "payments_disabled", "Le paiement n'est pas configuré");
  }
}

// [TEST : mock explicite] Le mode local retourne un paiement en attente sans appeler de fournisseur.
export class MockPaymentGateway implements PaymentGateway {
  readonly available = true;

  async createPaymentLink(input: PaymentLinkRequest): Promise<PaymentLinkResult> {
    return { paymentId: input.paymentId, checkoutUrl: null };
  }
}

const paymentLinkResponse = z.object({
  payment_id: z.string().min(1).max(64),
  status: z.string().min(1).max(64),
  payment_link: z.object({ link: z.string().url().optional() }).passthrough().optional(),
}).passthrough();

class HyperswitchResponseError extends Error {
  constructor(readonly status: number) {
    super("Hyperswitch returned an unsuccessful HTTP status");
  }
}

export interface HyperswitchClientOptions {
  baseUrl: string;
  apiKey: string;
  timeoutMs: number;
  nodeEnv: string;
  fetcher?: typeof fetch;
}

// [SÉCURITÉ : client serveur-à-serveur] Seuls les champs de paiement serveur sont envoyés;
// aucune donnée de carte ni aucun secret fournisseur ne sont transmis au navigateur ou au logger.
export class HyperswitchClient implements PaymentGateway {
  readonly available = true;
  private readonly fetcher: typeof fetch;

  constructor(private readonly options: HyperswitchClientOptions) {
    if (!isSafeHyperswitchBaseUrl(options.baseUrl, options.nodeEnv)) {
      throw new Error("Hyperswitch base URL is not allowed");
    }
    if (!options.apiKey) throw new Error("Hyperswitch API key is missing");
    this.fetcher = options.fetcher ?? fetch;
  }

  async createPaymentLink(input: PaymentLinkRequest): Promise<PaymentLinkResult> {
    if (!input.returnUrl || !isSafePaymentsReturnUrl(input.returnUrl, this.options.nodeEnv)) {
      throw new AppError(503, "payments_misconfigured", "URL de retour de paiement non configurée");
    }
    let response: unknown;
    try {
      response = await this.requestJson("/payments", "POST", {
        amount: input.amountCents,
        currency: input.currency,
        payment_id: input.paymentId,
        payment_link: true,
        return_url: input.returnUrl,
      });
    } catch (error) {
      if (!(error instanceof HyperswitchResponseError)) throw error;
      if (error.status !== 400) {
        throw new AppError(502, "payment_provider_rejected", "Le fournisseur de paiement a refusé la requête");
      }
      try {
        response = await this.requestJson(`/payments/${encodeURIComponent(input.paymentId)}`, "GET");
      } catch (lookupError) {
        if (lookupError instanceof HyperswitchResponseError) {
          throw new AppError(502, "payment_provider_rejected", "Le fournisseur de paiement a refusé la requête");
        }
        throw lookupError;
      }
    }

    const parsed = paymentLinkResponse.safeParse(response);
    if (!parsed.success || parsed.data.payment_id !== input.paymentId) {
      throw new AppError(502, "payment_provider_invalid_response", "Réponse invalide du fournisseur de paiement");
    }

    const checkoutUrl = parsed.data.payment_link?.link ?? null;
    if (
      (!checkoutUrl && parsed.data.status === "requires_payment_method") ||
      (checkoutUrl && !isSafePaymentsReturnUrl(checkoutUrl, this.options.nodeEnv))
    ) {
      throw new AppError(502, "payment_provider_invalid_response", "Réponse invalide du fournisseur de paiement");
    }
    return { paymentId: parsed.data.payment_id, checkoutUrl };
  }

  private async requestJson(path: string, method: "GET" | "POST", body?: Record<string, unknown>): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs);
    try {
      const response = await this.fetcher(new URL(path, this.options.baseUrl), {
        method,
        headers: {
          "Content-Type": "application/json",
          "api-key": this.options.apiKey,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        redirect: "error",
        signal: controller.signal,
      });

      let payload: unknown;
      try {
        payload = JSON.parse(await response.text()) as unknown;
      } catch {
        throw new AppError(502, "payment_provider_invalid_response", "Réponse invalide du fournisseur de paiement");
      }
      if (!response.ok) throw new HyperswitchResponseError(response.status);
      return payload;
    } catch (error) {
      if (error instanceof AppError || error instanceof HyperswitchResponseError) throw error;
      if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) {
        throw new AppError(504, "payment_provider_timeout", "Le fournisseur de paiement n'a pas répondu à temps");
      }
      throw new AppError(502, "payment_provider_unavailable", "Le fournisseur de paiement est indisponible");
    } finally {
      clearTimeout(timeout);
    }
  }
}

// [SÉCURITÉ : mode explicite] Le mock est disponible uniquement si le mode est choisi et validé en non-production.
export function createPaymentGateway(options: {
  mode: "disabled" | "mock" | "hyperswitch";
  baseUrl?: string;
  apiKey?: string;
  timeoutMs: number;
  nodeEnv: string;
}): PaymentGateway {
  if (options.mode === "disabled") return new DisabledPaymentGateway();
  if (options.mode === "mock") return new MockPaymentGateway();
  if (!options.baseUrl || !options.apiKey) {
    throw new Error("Hyperswitch configuration was not validated");
  }
  return new HyperswitchClient({
    baseUrl: options.baseUrl,
    apiKey: options.apiKey,
    timeoutMs: options.timeoutMs,
    nodeEnv: options.nodeEnv,
  });
}
