/**
 * Ponto 2 — cartão do cliente na Duffel (decisão do presidente
 * 20/dez/2026: "Não será por saldo"). Modelo Duffel Cards:
 * o cliente paga a companhia direto (supplier = merchant of
 * record, valor EXATO da oferta, sem markup na transação);
 * a taxa da agência é cobrança separada e só é capturada
 * depois do bilhete verificado — nunca cobrar sem emitir.
 *
 * Tudo atrás de gate duplo, fail-closed:
 *  - DUFFEL_CARD_APPROVED=true  (aprovação da Duffel via Dashboard)
 *  - DUFFEL_CUSTOMER_CARD_ENABLED=true (ordem do presidente)
 * Sem os dois, nenhuma ordem por cartão é tentada.
 */

export interface CustomerCardGateEnv {
  DUFFEL_CARD_APPROVED?: string;
  DUFFEL_CUSTOMER_CARD_ENABLED?: string;
}

export function customerCardGate(env: CustomerCardGateEnv = process.env as CustomerCardGateEnv): {
  open: boolean;
  reason: string;
} {
  if (env.DUFFEL_CARD_APPROVED !== "true") {
    return { open: false, reason: "duffel_card_not_approved" };
  }
  if (env.DUFFEL_CUSTOMER_CARD_ENABLED !== "true") {
    return { open: false, reason: "customer_card_disabled_by_owner" };
  }
  return { open: true, reason: "open" };
}

export interface CustomerCardPaymentInput {
  /** Valor EXATO da oferta + serviços (charge_amount precificado). */
  amount: string;
  currency: string;
  /** Sessão 3DS com status ready_for_payment. */
  threeDSecureSessionId: string;
  threeDSecureStatus: string;
}

export interface DuffelCardPaymentPayload {
  type: "card";
  amount: string;
  currency: string;
  three_d_secure_session_id: string;
}

/**
 * Monta o payments[] da ordem. Fail-closed: gate fechado, 3DS
 * não pronto ou valor inválido = erro, ordem nunca tentada.
 */
export function buildCustomerCardPayment(
  input: CustomerCardPaymentInput,
  env: CustomerCardGateEnv = process.env as CustomerCardGateEnv,
): DuffelCardPaymentPayload {
  const gate = customerCardGate(env);
  if (!gate.open) {
    throw new Error(`Customer card payment blocked: ${gate.reason}`);
  }
  if (input.threeDSecureStatus !== "ready_for_payment") {
    throw new Error(
      `3DS session not ready_for_payment (status=${input.threeDSecureStatus || "missing"}) — order not attempted`,
    );
  }
  if (!input.threeDSecureSessionId) {
    throw new Error("Missing three_d_secure_session_id — order not attempted");
  }
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`Invalid card payment amount: ${input.amount}`);
  }
  if (!/^[A-Z]{3}$/.test(input.currency || "")) {
    throw new Error(`Invalid card payment currency: ${input.currency}`);
  }
  return {
    type: "card",
    amount: amount.toFixed(2),
    currency: input.currency,
    three_d_secure_session_id: input.threeDSecureSessionId,
  };
}

/**
 * Divisão honesta do total exibido: companhia recebe o valor
 * exato da oferta no cartão do cliente; a agência cobra a taxa
 * dela separada (Stripe), itemizada antes do pagamento.
 * Markup dentro da transação Duffel é proibido pelo modelo.
 */
export function splitCustomerCardTotal(input: {
  offerAmount: string;
  agencyFeeAmount: string;
  currency: string;
}): {
  supplierCharge: { amount: string; currency: string };
  agencyFeeCharge: { amount: string; currency: string };
  totalDisplayed: string;
} {
  const offer = Number(input.offerAmount);
  const fee = Number(input.agencyFeeAmount);
  if (!Number.isFinite(offer) || offer <= 0) {
    throw new Error(`Invalid offer amount: ${input.offerAmount}`);
  }
  if (!Number.isFinite(fee) || fee < 0) {
    throw new Error(`Invalid agency fee: ${input.agencyFeeAmount}`);
  }
  return {
    supplierCharge: { amount: offer.toFixed(2), currency: input.currency },
    agencyFeeCharge: { amount: fee.toFixed(2), currency: input.currency },
    totalDisplayed: (offer + fee).toFixed(2),
  };
}

export type AgencyFeeDecision =
  | { action: "capture_fee"; reason: "ticket_verified" }
  | { action: "hold_fee"; reason: "awaiting_ticket" }
  | { action: "refund_fee"; reason: "issuance_failed" }
  | { action: "no_charge"; reason: "order_not_created" };

/**
 * Garantia "nunca cobrar sem emitir": a taxa da agência só é
 * capturada com e-ticket verificado nos documents da ordem.
 * Emissão falhou depois de capturar = reembolso automático.
 */
export function decideAgencyFee(input: {
  orderCreated: boolean;
  ticketNumbers: string[];
  issuanceFailed: boolean;
  feeCaptured: boolean;
}): AgencyFeeDecision {
  if (!input.orderCreated) return { action: "no_charge", reason: "order_not_created" };
  if (input.ticketNumbers.length > 0) return { action: "capture_fee", reason: "ticket_verified" };
  if (input.issuanceFailed) {
    return input.feeCaptured
      ? { action: "refund_fee", reason: "issuance_failed" }
      : { action: "no_charge", reason: "order_not_created" };
  }
  return { action: "hold_fee", reason: "awaiting_ticket" };
}

/**
 * Headers antifraude Duffel (x-duffel-device-ip / user-agent):
 * opcionais hoje, obrigatórios no API v3; valores inválidos são
 * descartados pela Duffel e nunca quebram a requisição.
 */
export function deviceHeaders(input: {
  ip?: string | null;
  userAgent?: string | null;
}): Record<string, string> {
  const headers: Record<string, string> = {};
  const ip = String(input.ip || "").trim();
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(ip) || /^[0-9a-fA-F:]+$/.test(ip)) {
    headers["x-duffel-device-ip"] = ip;
  }
  const ua = String(input.userAgent || "").trim().slice(0, 512);
  if (ua) headers["x-duffel-device-user-agent"] = ua;
  return headers;
}
