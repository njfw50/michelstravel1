/**
 * Desenho de pagamento — ordem do presidente 20/dez/2026 20:51:
 * reserva feita → cliente paga na hora (Klarna e outros métodos
 * Stripe, cartão, 2+ cartões se quiser) → confirmação → emissão
 * direta do bilhete.
 *
 * CONFLITO CENTRAL (dito plainamente): na Duffel com cartão do
 * cliente, a companhia é merchant of record, cobra o valor EXATO
 * da oferta num ÚNICO cartão (payments: "only support a single
 * payment"). Klarna/BNPL e split 2+ cartões NÃO entram nessa
 * transação. Portanto há duas rotas, nunca misturadas:
 *  A) duffel_single_card — tarifa exata num cartão (DuffelCardForm
 *     + 3DS); taxa da agência separada no Stripe (qualquer método).
 *  B) stripe_total — Stripe cobra o TOTAL (Klarna/Affirm/Afterpay,
 *     wallets, split 2+ cartões); agência é merchant of record e
 *     cumpre a reserva por canal que aceite pagamento da agência
 *     (TAAP/Cruise Brothers), NUNCA por saldo Duffel (descartado
 *     pelo presidente) e nunca fingindo que é a rota A.
 * Rota B só abre com gate próprio + ordem do presidente, porque
 * muda quem responde por chargeback e o custo (BNPL ~6%).
 *
 * Tudo atrás de gate duplo fail-closed, sem método live ligado:
 *  - PAYMENT_FLOW_APPROVED=true (ordem do presidente)
 *  - STRIPE_METHODS_ENABLED=true (métodos ligados no Dashboard)
 * PCI: dado de cartão nunca toca nosso servidor (Stripe Elements /
 * DuffelCardForm). Webhook é a fonte da verdade do pagamento.
 */

export interface PaymentFlowGateEnv {
  PAYMENT_FLOW_APPROVED?: string;
  STRIPE_METHODS_ENABLED?: string;
  STRIPE_TOTAL_ROUTE_APPROVED?: string;
}

export function paymentFlowGate(env: PaymentFlowGateEnv = process.env as PaymentFlowGateEnv) {
  if (env.PAYMENT_FLOW_APPROVED !== "true")
    return { open: false, reason: "payment_flow_not_approved_by_owner" };
  if (env.STRIPE_METHODS_ENABLED !== "true")
    return { open: false, reason: "stripe_methods_not_enabled" };
  return { open: true, reason: "open" };
}

export type StripeMethodId =
  | "card" | "klarna" | "affirm" | "afterpay_clearpay" | "link"
  | "apple_pay" | "google_pay" | "cash_app_pay" | "us_bank_account"
  | "pix";

export interface StripeMethodInfo {
  id: StripeMethodId;
  /** Taxa Stripe US publicada (dez/2026); confirmar no Dashboard. */
  feePercent: number;
  feeFixedCents: number;
  feeCapCents?: number;
  /** Confirmação imediata o bastante pra emitir na hora? */
  instantConfirmation: boolean;
  /** Serve pra cobrar o TOTAL da viagem na rota B? */
  totalRoute: boolean;
  note: string;
}

/** Catálogo real pra conta US; elegibilidade final é do Dashboard. */
export const STRIPE_METHODS: StripeMethodInfo[] = [
  { id: "card", feePercent: 2.9, feeFixedCents: 30, instantConfirmation: true, totalRoute: true, note: "+1.5% cartão internacional, +1% conversão" },
  { id: "klarna", feePercent: 5.99, feeFixedCents: 30, instantConfirmation: true, totalRoute: true, note: "Pay in 4 / 30 dias / financiamento até 36m; cliente US; aprovação da Klarna" },
  { id: "affirm", feePercent: 6, feeFixedCents: 30, instantConfirmation: true, totalRoute: true, note: "US$50–30.000; até 36m; APR do cliente 10–36%" },
  { id: "afterpay_clearpay", feePercent: 6, feeFixedCents: 30, instantConfirmation: true, totalRoute: true, note: "Pay in 4; teto US$1–4k conforme cliente" },
  { id: "link", feePercent: 2.9, feeFixedCents: 30, instantConfirmation: true, totalRoute: true, note: "cartão salvo Stripe; banco instantâneo 2.6%+30¢" },
  { id: "apple_pay", feePercent: 2.9, feeFixedCents: 30, instantConfirmation: true, totalRoute: true, note: "taxa de cartão" },
  { id: "google_pay", feePercent: 2.9, feeFixedCents: 30, instantConfirmation: true, totalRoute: true, note: "taxa de cartão" },
  { id: "cash_app_pay", feePercent: 2.9, feeFixedCents: 30, instantConfirmation: true, totalRoute: true, note: "cliente US" },
  { id: "us_bank_account", feePercent: 0.8, feeFixedCents: 0, feeCapCents: 500, instantConfirmation: false, totalRoute: false, note: "ACH: liquidação dias, retorno até 60d — NÃO emite na hora" },
  { id: "pix", feePercent: 2, feeFixedCents: 0, instantConfirmation: true, totalRoute: true, note: "cliente Brasil, conta US aceita; IOF 3.5% do cliente; +1.5% intl" },
];

/** Boleto: só conta Stripe Brasil + cliente Brasil + BRL. Conta US não. */
export const BOLETO_ELIGIBLE_US_ACCOUNT = false;

export function methodFeeCents(method: StripeMethodId, amountCents: number): number {
  const m = STRIPE_METHODS.find((x) => x.id === method);
  if (!m) throw new Error(`Unknown Stripe method: ${method}`);
  if (!Number.isInteger(amountCents) || amountCents <= 0)
    throw new Error(`Invalid amount cents: ${amountCents}`);
  let fee = Math.round((amountCents * m.feePercent) / 100) + m.feeFixedCents;
  if (m.feeCapCents !== undefined) fee = Math.min(fee, m.feeCapCents);
  return fee;
}

export type PaymentRoute = "duffel_single_card" | "stripe_total";

/**
 * Decide a rota sem misturar: BNPL/split/total-Stripe exigem rota B
 * aprovada; sem aprovação, fail-closed (nunca cai pra saldo).
 */
export function decideRoute(
  input: { method: StripeMethodId; splitCards: number; payTotalViaStripe: boolean },
  env: PaymentFlowGateEnv = process.env as PaymentFlowGateEnv,
): { route: PaymentRoute } {
  const gate = paymentFlowGate(env);
  if (!gate.open) throw new Error(`Payment flow blocked: ${gate.reason}`);
  const needsTotal =
    input.payTotalViaStripe || input.splitCards > 1 ||
    ["klarna", "affirm", "afterpay_clearpay", "pix"].includes(input.method);
  if (!needsTotal) return { route: "duffel_single_card" };
  if (env.STRIPE_TOTAL_ROUTE_APPROVED !== "true")
    throw new Error("Stripe total route blocked: stripe_total_route_not_approved_by_owner");
  const m = STRIPE_METHODS.find((x) => x.id === input.method);
  if (!m?.totalRoute || !m.instantConfirmation)
    throw new Error(`Method ${input.method} cannot confirm instantly for issuance`);
  return { route: "stripe_total" };
}

/**
 * Split 2+ cartões (rota B): autoriza TODOS antes de capturar
 * qualquer um; falha de um cancela as autorizações dos outros;
 * captura só com todos autorizados; reembolso por cartão na
 * mesma proporção. Soma exata em centavos, mínimo por cartão.
 */
export function planSplit(input: {
  totalCents: number;
  partsCents: number[];
  minPartCents?: number;
}): { partsCents: number[]; captureOrder: string } {
  const min = input.minPartCents ?? 5000; // US$50
  if (input.partsCents.length < 2 || input.partsCents.length > 4)
    throw new Error("Split requires 2 to 4 cards");
  for (const p of input.partsCents) {
    if (!Number.isInteger(p) || p < min)
      throw new Error(`Each card must be at least ${min} cents`);
  }
  const sum = input.partsCents.reduce((a, b) => a + b, 0);
  if (sum !== input.totalCents)
    throw new Error(`Split sum ${sum} != total ${input.totalCents}`);
  return {
    partsCents: [...input.partsCents],
    captureOrder: "authorize_all_then_capture_all; any_failure_voids_all",
  };
}

export type FlowState =
  | "reserved" | "awaiting_payment" | "payment_confirmed"
  | "issuing" | "issued" | "payment_failed" | "refunding" | "refunded";

const TRANSITIONS: Record<FlowState, FlowState[]> = {
  reserved: ["awaiting_payment"],
  awaiting_payment: ["payment_confirmed", "payment_failed"],
  payment_failed: ["awaiting_payment"],
  payment_confirmed: ["issuing", "refunding"],
  issuing: ["issued", "refunding"],
  issued: [],
  refunding: ["refunded"],
  refunded: [],
};

/**
 * Máquina de estados: nunca emitir sem pagamento confirmado por
 * webhook; emissão falhou depois de cobrar = refunding automático.
 * Idempotente: repetir o mesmo estado é no-op, não duplica.
 */
export function transition(from: FlowState, to: FlowState): FlowState {
  if (from === to) return from;
  if (!TRANSITIONS[from].includes(to))
    throw new Error(`Invalid payment flow transition: ${from} -> ${to}`);
  return to;
}

/**
 * Hold / reserva pra pagar depois — regra do presidente
 * 20/dez/2026 20:52: a única permitida é 24 horas. Teto duro:
 * mesmo se a companhia der prazo maior, expira em 24h; prazo
 * menor da companhia prevalece; companhia sem hold = sem
 * reserva pra depois (pagar na hora ou não reservar).
 * Expiração automática, preço garantido ou não dito com
 * clareza, aviso antes de expirar, nenhuma cobrança sem
 * confirmação do cliente. Substitui qualquer prazo maior.
 */
export const HOLD_MAX_HOURS = 24;

export type HoldDecision =
  | { allowed: true; expiresAt: Date; priceGuaranteed: boolean; warnAt: Date }
  | { allowed: false; reason: "airline_no_hold" | "deadline_passed" };

export function decideHold(input: {
  airlineAllowsHold: boolean;
  airlineDeadline: Date | null;
  priceGuaranteed: boolean;
  now?: Date;
}): HoldDecision {
  const now = input.now ?? new Date();
  if (!input.airlineAllowsHold || !input.airlineDeadline)
    return { allowed: false, reason: "airline_no_hold" };
  const cap = new Date(now.getTime() + HOLD_MAX_HOURS * 3600_000);
  const expiresAt = input.airlineDeadline < cap ? input.airlineDeadline : cap;
  if (expiresAt <= now) return { allowed: false, reason: "deadline_passed" };
  return {
    allowed: true,
    expiresAt,
    priceGuaranteed: input.priceGuaranteed,
    warnAt: new Date(expiresAt.getTime() - 4 * 3600_000),
  };
}

/** Aviso 4h antes; vencido, expira sozinho sem cobrar nada. */
export function holdExpiryNotice(input: { expiresAt: Date; now?: Date }): "none" | "warn" | "expire" {
  const now = input.now ?? new Date();
  if (now >= input.expiresAt) return "expire";
  if (now >= new Date(input.expiresAt.getTime() - 4 * 3600_000)) return "warn";
  return "none";
}

/** UX sênior/flashcard: uma pergunta por cartão, PT/EN/ES, sem jargão. */
export const PAYMENT_UX_STEPS = {
  pt: ["Como você quer pagar?", "Um cartão só ou dividir em dois?", "Confira o valor total.", "Pagamento confirmado. Emitindo seu bilhete."],
  en: ["How would you like to pay?", "One card or split between two?", "Check the total amount.", "Payment confirmed. Issuing your ticket."],
  es: ["¿Cómo quieres pagar?", "¿Una tarjeta o dividir entre dos?", "Revisa el monto total.", "Pago confirmado. Emitiendo tu boleto."],
} as const;
