/**
 * Lacunas jurídicas aplicadas — ordem do presidente 20/dez/2026 20:59:
 * "Aplicar o que se fizer necessário."
 * Pesquisa informativa (não parecer de advogado) de 20/dez/2026.
 * Tudo fail-closed, atrás dos gates de pagamento já existentes;
 * cobrança real segue desligada até ordem expressa.
 */
import { createHash } from "crypto";

/* 1) Seller of travel — a lei segue o residente, não o escritório.
 * CA/FL/HI: cobertura via Cruise Brothers (confirmar alcance por
 * escrito — decisão/advogado). WA e MD: BLOQUEADOS até registro/
 * cobertura confirmada. Número CST/ST nunca inventado: só exibe
 * se vier de env configurada com o número real. */
export const SELLER_BLOCKED_STATES = ["WA", "MD"] as const;
export const SELLER_COVERED_STATES = ["CA", "FL", "HI"] as const;

export interface SellerEnv {
  SELLER_COVERAGE_CONFIRMED_STATES?: string; // ex.: "CA,FL,HI"
  SELLER_REGISTRATION_NUMBERS?: string; // ex.: "CA:CST-0000000,FL:ST-00000"
}

export function sellerGate(
  residenceState: string | null | undefined,
  env: SellerEnv = process.env as SellerEnv,
): { allowed: boolean; reason: string; registrationNumber: string | null } {
  const st = (residenceState ?? "").trim().toUpperCase();
  if (!st) return { allowed: false, reason: "residence_state_required", registrationNumber: null };
  if ((SELLER_BLOCKED_STATES as readonly string[]).includes(st))
    return { allowed: false, reason: `seller_registration_pending_${st}`, registrationNumber: null };
  const covered = new Set(
    (env.SELLER_COVERAGE_CONFIRMED_STATES ?? SELLER_COVERED_STATES.join(","))
      .split(",").map((s) => s.trim().toUpperCase()).filter(Boolean),
  );
  const numbers = new Map(
    (env.SELLER_REGISTRATION_NUMBERS ?? "").split(",")
      .map((p) => p.split(":").map((s) => s.trim()))
      .filter((p) => p.length === 2 && p[0] && p[1])
      .map((p) => [p[0].toUpperCase(), p[1]]),
  );
  if ((SELLER_COVERED_STATES as readonly string[]).includes(st) && !covered.has(st))
    return { allowed: false, reason: `seller_coverage_unconfirmed_${st}`, registrationNumber: null };
  return { allowed: true, reason: "ok", registrationNumber: numbers.get(st) ?? null };
}

export const SELLER_BLOCKED_COPY = {
  pt: "Ainda não vendemos online para residentes deste estado. Fale conosco no WhatsApp (862) 350-1161 que a gente te atende pessoalmente.",
  en: "We do not sell online to residents of this state yet. Message us on WhatsApp (862) 350-1161 and we will help you personally.",
  es: "Todavía no vendemos en línea a residentes de este estado. Escríbenos por WhatsApp (862) 350-1161 y te atendemos personalmente.",
} as const;

/* 2) DOT 14 CFR 399.84/399.88 + FTC junk fees (hotel/pacote):
 * preço total primeiro e mais proeminente; taxa da agência
 * itemizada por passageiro/serviço ANTES do aceite; bagagem na
 * confirmação e no e-mail; 24h só onde a companhia der e a
 * reserva for 7+ dias antes; reembolso na forma original
 * 7 dias úteis (cartão) / 20 dias (outros); rota B o dever de
 * reembolsar é da agência, explícito. */
export interface PriceDisclosure {
  totalCents: number;
  fareCents: number;
  taxesCents: number;
  agencyFeePerPassengerCents: number;
  passengers: number;
  baggage: { carryOnIncluded: boolean; checkedIncluded: boolean; checkedFeeCents: number | null };
}

export function validatePriceDisclosure(d: PriceDisclosure): string[] {
  const errors: string[] = [];
  const feeTotal = d.agencyFeePerPassengerCents * d.passengers;
  if (d.totalCents !== d.fareCents + d.taxesCents + feeTotal)
    errors.push("total_must_equal_fare_plus_taxes_plus_itemized_fee");
  if (d.passengers < 1) errors.push("passengers_required");
  if (!d.baggage.checkedIncluded && d.baggage.checkedFeeCents === null)
    errors.push("checked_baggage_fee_must_be_disclosed");
  return errors;
}

export function promise24h(input: {
  airlineOffers24h: boolean;
  departureAt: Date;
  bookedAt?: Date;
}): boolean {
  const booked = input.bookedAt ?? new Date();
  const sevenDays = 7 * 24 * 3600_000;
  return input.airlineOffers24h && input.departureAt.getTime() - booked.getTime() >= sevenDays;
}

export function refundDeadline(input: { method: "card" | "other"; route: "duffel_single_card" | "stripe_total"; cancelledAt: Date }) {
  const days = input.method === "card" ? 7 : 20;
  return {
    businessDays: days,
    dueBy: new Date(input.cancelledAt.getTime() + days * 24 * 3600_000),
    owedBy: input.route === "stripe_total" ? "agency" : "airline",
    originalFormOfPayment: true,
  } as const;
}

export const REFUND_COPY = {
  pt: "Cancelamento ou mudança significativa: reembolso na forma original de pagamento, em até 7 dias úteis no cartão ou 20 dias nos outros métodos.",
  en: "Cancellation or significant change: refund to the original form of payment, within 7 business days for cards or 20 days for other methods.",
  es: "Cancelación o cambio significativo: reembolso a la forma original de pago, en hasta 7 días hábiles con tarjeta o 20 días con otros métodos.",
} as const;

/* 3) Aceite eletrônico E-SIGN/UETA: hash do texto aceito, versão
 * dos termos, timestamp, IP/user-agent, valor/método; cópia
 * entregável ao cliente; retenção 5 anos (política configurável). */
export const ACCEPTANCE_RETENTION_YEARS = 5;

export interface AcceptanceRecord {
  termsVersion: string;
  textHash: string;
  acceptedAt: string;
  ip: string | null;
  userAgent: string | null;
  amountCents: number;
  currency: "USD";
  method: string;
  retainUntil: string;
}

export function buildAcceptance(input: {
  acceptedText: string;
  termsVersion: string;
  ip?: string | null;
  userAgent?: string | null;
  amountCents: number;
  method: string;
  now?: Date;
  retentionYears?: number;
}): AcceptanceRecord {
  if (!input.acceptedText.trim()) throw new Error("accepted_text_required");
  if (!input.termsVersion.trim()) throw new Error("terms_version_required");
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0)
    throw new Error("amount_required");
  const now = input.now ?? new Date();
  const retain = new Date(now);
  retain.setFullYear(retain.getFullYear() + (input.retentionYears ?? ACCEPTANCE_RETENTION_YEARS));
  return {
    termsVersion: input.termsVersion,
    textHash: createHash("sha256").update(input.acceptedText, "utf8").digest("hex"),
    acceptedAt: now.toISOString(),
    ip: input.ip ?? null,
    userAgent: input.userAgent ?? null,
    amountCents: input.amountCents,
    currency: "USD",
    method: input.method,
    retainUntil: retain.toISOString(),
  };
}

export function acceptanceCustomerCopy(r: AcceptanceRecord, lang: "pt" | "en" | "es"): string {
  const amount = (r.amountCents / 100).toFixed(2);
  const lines = {
    pt: `Confirmação de pagamento aceita em ${r.acceptedAt}. Valor: US$ ${amount}. Método: ${r.method}. Termos versão ${r.termsVersion}. Código do aceite: ${r.textHash.slice(0, 16)}.`,
    en: `Payment confirmation accepted on ${r.acceptedAt}. Amount: US$ ${amount}. Method: ${r.method}. Terms version ${r.termsVersion}. Acceptance code: ${r.textHash.slice(0, 16)}.`,
    es: `Confirmación de pago aceptada el ${r.acceptedAt}. Monto: US$ ${amount}. Método: ${r.method}. Términos versión ${r.termsVersion}. Código de aceptación: ${r.textHash.slice(0, 16)}.`,
  };
  return lines[lang];
}

/* 4) BNPL: nunca "sem juros" sem "se pago em dia"; late fee e
 * report a bureau visíveis antes do aceite; parcelamento só EUA,
 * fora integral USD (regra do presidente 20/dez/2026). */
export const BNPL_METHODS = ["klarna", "affirm", "afterpay_clearpay"] as const;

export function bnplAllowed(input: { method: string; customerCountry: string }): boolean {
  if (!(BNPL_METHODS as readonly string[]).includes(input.method)) return true;
  return input.customerCountry.trim().toUpperCase() === "US";
}

export const BNPL_COPY = {
  pt: "Parcele sem juros se pago em dia. Atraso pode gerar multa e afetar seu crédito. Aprovação e condições são do provedor do parcelamento.",
  en: "Pay over time with no interest if paid on time. Late payments may incur fees and affect your credit. Approval and terms are set by the financing provider.",
  es: "Paga a plazos sin intereses si pagas a tiempo. El atraso puede generar cargos y afectar tu crédito. La aprobación y las condiciones son del proveedor de financiamiento.",
} as const;

export function validateBnplCopy(copy: string): boolean {
  const lower = copy.toLowerCase();
  const claimsNoInterest = /sem juros|no interest|sin intereses|0%/.test(lower);
  if (!claimsNoInterest) return true;
  return /se pago em dia|if paid on time|si pagas a tiempo/.test(lower);
}

/* 6) NJ Consumer Fraud Act: preço/condição exatos PT/EN/ES,
 * sem "grátis" enganoso. "Grátis" só com condição ao lado. */
export function validateFreeClaim(copy: string): boolean {
  const lower = copy.toLowerCase();
  if (!/\bgrátis\b|\bgratis\b|\bfree\b/.test(lower)) return true;
  return /cancel|cancelamento|cancelación|se pago|if paid|si pagas|incluíd|included|incluid/.test(lower);
}

/* 5) PCI SAQ A + privacidade + acessibilidade + marketing:
 * checklist documentado em docs/compliance-checklist.md;
 * cadastro→disparo segue SEGURADO (TCPA/CAN-SPAM). */
export const MARKETING_DISPATCH_HELD = true;
