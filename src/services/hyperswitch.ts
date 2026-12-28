import { AppError } from "../middleware/errors";
import { isSafeHyperswitchBaseUrl, isSafePaymentsReturnUrl } from "../config";
import { z } from "zod";

export interface PaymentSessionRequest {
  paymentId: string;
  bookingId: string;
  amountCents: number;
  currency: string;
  returnUrl?: string;
  usePaymentLink?: boolean;
}

export interface PaymentSessionResult {
  paymentId: string;
  status: string;
  clientSecret: string | null;
  checkoutUrl: string | null;
}

export interface PaymentStatusResult {
  paymentId: string;
  status: string;
  amountCents?: number;
  currency?: string;
}

export interface RefundRequest {
  paymentId: string;
  refundId: string;
  amountCents: number;
  reason?: string;
}

export interface RefundResult {
  refundId: string;
  paymentId: string;
  status: string;
  amountCents: number;
}

export interface PaymentGateway {
  readonly available: boolean;
  createPaymentSession(input: PaymentSessionRequest): Promise<PaymentSessionResult>;
  getPaymentStatus(paymentId: string): Promise<PaymentStatusResult>;
  createRefund(input: RefundRequest): Promise<RefundResult>;
}

// [SÉCURITÉ : mode désactivé] Une configuration absente ne produit jamais un paiement réussi.
export class DisabledPaymentGateway implements PaymentGateway {
  readonly available = false;

  async createPaymentSession(): Promise<PaymentSessionResult> {
    throw new AppError(503, "payments_disabled", "Le paiement n'est pas configuré");
  }

  async getPaymentStatus(): Promise<PaymentStatusResult> {
    throw new AppError(503, "payments_disabled", "Le paiement n'est pas configuré");
  }

  async createRefund(): Promise<RefundResult> {
    throw new AppError(503, "payments_disabled", "Le paiement n'est pas configuré");
  }
}

// [TEST : mock explicite] Le mode local retourne un paiement en attente sans appeler de fournisseur.
export class MockPaymentGateway implements PaymentGateway {
  readonly available = true;

  async createPaymentSession(input: PaymentSessionRequest): Promise<PaymentSessionResult> {
    return {
      paymentId: input.paymentId,
      status: "requires_payment_method",
      clientSecret: null,
      checkoutUrl: null,
    };
  }

  async getPaymentStatus(paymentId: string): Promise<PaymentStatusResult> {
    return { paymentId, status: "requires_payment_method" };
  }

  async createRefund(input: RefundRequest): Promise<RefundResult> {
    return {
      refundId: input.refundId,
      paymentId: input.paymentId,
      status: "succeeded",
      amountCents: input.amountCents,
    };
  }
}

const paymentResponseSchema = z.object({
  payment_id: z.string().min(1).max(64),
  status: z.string().min(1).max(64),
  amount: z.number().int().nonnegative().optional(),
  currency: z.string().min(3).max(8).optional(),
  client_secret: z.string().min(1).max(512).nullable().optional(),
  payment_link: z.object({ link: z.string().url().optional() }).passthrough().nullable().optional(),
}).passthrough();

const refundResponseSchema = z.object({
  refund_id: z.string().min(1).max(64),
  payment_id: z.string().min(1).max(64),
  status: z.string().min(1).max(64),
  amount: z.number().int().nonnegative(),
}).passthrough();

class HyperswitchResponseError extends Error {
  constructor(readonly status: number) {
    super("Hyperswitch returned an unsuccessful HTTP status");
  }
}

export interface HyperswitchClientOptions {
  baseUrl: string;
  apiKey: string;
  profileId?: string;
  timeoutMs: number;
  nodeEnv: string;
  fetcher?: typeof fetch;
}

// [SÉCURITÉ : client serveur-à-serveur] Seuls les champs de paiement serveur sont envoyés ;
// aucune donnée de carte ni clé secrète n'est exposée au navigateur ou journalisée.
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

  async createPaymentSession(input: PaymentSessionRequest): Promise<PaymentSessionResult> {
    if (!input.returnUrl || !isSafePaymentsReturnUrl(input.returnUrl, this.options.nodeEnv)) {
      throw new AppError(503, "payments_misconfigured", "URL de retour de paiement non configurée");
    }
    const payload: Record<string, unknown> = {
      amount: input.amountCents,
      currency: input.currency,
      payment_id: input.paymentId,
      merchant_order_reference_id: input.bookingId,
      confirm: false,
      return_url: input.returnUrl,
    };
    if (this.options.profileId) payload.profile_id = this.options.profileId;
    if (input.usePaymentLink) payload.payment_link = true;

    let response: unknown;
    try {
      response = await this.requestJson("/payments", "POST", payload);
    } catch (error) {
      if (!(error instanceof HyperswitchResponseError)) throw error;
      if (error.status !== 400 && error.status !== 409) {
        throw new AppError(502, "payment_provider_rejected", "Le fournisseur de paiement a refusé la requête");
      }
      // Idempotence fournisseur : si payment_id existe déjà, on récupère l'état réel via GET.
      try {
        response = await this.requestJson(`/payments/${encodeURIComponent(input.paymentId)}`, "GET");
      } catch (lookupError) {
        if (lookupError instanceof HyperswitchResponseError) {
          throw new AppError(502, "payment_provider_rejected", "Le fournisseur de paiement a refusé la requête");
        }
        throw lookupError;
      }
    }

    const parsed = paymentResponseSchema.safeParse(response);
    if (!parsed.success || parsed.data.payment_id !== input.paymentId) {
      throw new AppError(502, "payment_provider_invalid_response", "Réponse invalide du fournisseur de paiement");
    }

    const clientSecret = parsed.data.client_secret ?? null;
    const checkoutUrl = parsed.data.payment_link?.link ?? null;
    if (checkoutUrl && !isSafePaymentsReturnUrl(checkoutUrl, this.options.nodeEnv)) {
      throw new AppError(502, "payment_provider_invalid_response", "Réponse invalide du fournisseur de paiement");
    }
    if (!clientSecret && !checkoutUrl && parsed.data.status === "requires_payment_method") {
      throw new AppError(502, "payment_provider_invalid_response", "Réponse invalide du fournisseur de paiement");
    }
    return {
      paymentId: parsed.data.payment_id,
      status: parsed.data.status,
      clientSecret,
      checkoutUrl,
    };
  }

  async getPaymentStatus(paymentId: string): Promise<PaymentStatusResult> {
    let response: unknown;
    try {
      response = await this.requestJson(`/payments/${encodeURIComponent(paymentId)}`, "GET");
    } catch (error) {
      if (error instanceof HyperswitchResponseError) {
        throw new AppError(502, "payment_provider_rejected", "Impossible de vérifier le paiement");
      }
      throw error;
    }

    const parsed = paymentResponseSchema.safeParse(response);
    if (!parsed.success || parsed.data.payment_id !== paymentId) {
      throw new AppError(502, "payment_provider_invalid_response", "Réponse invalide du fournisseur de paiement");
    }
    return {
      paymentId: parsed.data.payment_id,
      status: parsed.data.status,
      amountCents: parsed.data.amount,
      currency: parsed.data.currency,
    };
  }

  async createRefund(input: RefundRequest): Promise<RefundResult> {
    let response: unknown;
    try {
      response = await this.requestJson("/refunds", "POST", {
        payment_id: input.paymentId,
        refund_id: input.refundId,
        amount: input.amountCents,
        ...(input.reason ? { reason: input.reason } : {}),
      });
    } catch (error) {
      if (error instanceof HyperswitchResponseError) {
        throw new AppError(502, "payment_provider_rejected", "Le remboursement a été refusé par le fournisseur");
      }
      throw error;
    }

    const parsed = refundResponseSchema.safeParse(response);
    if (!parsed.success || parsed.data.payment_id !== input.paymentId) {
      throw new AppError(502, "payment_provider_invalid_response", "Réponse invalide du fournisseur de paiement");
    }
    return {
      refundId: parsed.data.refund_id,
      paymentId: parsed.data.payment_id,
      status: parsed.data.status,
      amountCents: parsed.data.amount,
    };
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

// [SÉCURITÉ : mode explicite] Le mock est disponible uniquement si le mode est choisi en non-production.
export function createPaymentGateway(options: {
  mode: "disabled" | "mock" | "hyperswitch";
  baseUrl?: string;
  apiKey?: string;
  profileId?: string;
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
    profileId: options.profileId,
    timeoutMs: options.timeoutMs,
    nodeEnv: options.nodeEnv,
  });
}
