/**
 * O que a MIA pode afirmar sobre pagamento + emissão (presidente
 * 21/dez/2026 09:09 — "confirmar que foi feito o pagamento e a
 * emissão"). Texto fixo afirmando bilhete emitido sem amarrar no
 * status real é proibido: a MIA só confirma os dois quando a
 * reserva está paga/confirmada E ticketStatus === "issued".
 *
 * - issued:               pagamento confirmado + bilhete emitido.
 * - paid_pending_issuance: pagamento confirmado, emissão pendente.
 * - awaiting:             ainda sem confirmação de pagamento.
 * - attention:            cancelada/reembolsada/falha — a MIA não
 *                         afirma nada, manda falar com a agência.
 */
export type MiaBookingState =
  | "issued"
  | "paid_pending_issuance"
  | "awaiting"
  | "attention";

export interface MiaBookingStatusInput {
  status?: string | null;
  stripePaymentStatus?: string | null;
  ticketStatus?: string | null;
}

const norm = (v?: string | null) => String(v || "").trim().toLowerCase();

export function miaBookingState(booking: MiaBookingStatusInput | null | undefined): MiaBookingState {
  if (!booking) return "awaiting";
  const status = norm(booking.status);
  const payment = norm(booking.stripePaymentStatus);
  const ticket = norm(booking.ticketStatus);

  if (
    ["cancelled", "canceled", "refunded", "failed", "expired"].includes(status) ||
    ["cancelled", "canceled", "refunded", "failed", "expired"].includes(payment) ||
    ["cancelled", "canceled", "failed"].includes(ticket)
  ) {
    return "attention";
  }

  const paid =
    status === "confirmed" ||
    status === "completed" ||
    payment === "paid" ||
    payment === "captured" ||
    payment === "succeeded";

  if (paid && ticket === "issued") return "issued";
  if (paid) return "paid_pending_issuance";
  return "awaiting";
}

/**
 * Chave i18n do texto da MIA para o estado. `prefix` é "confirm.mia_intro"
 * (confirmação) ou "eticket.mia_text" (passo 7). Com localizador real e
 * bilhete emitido, usa a variante que nomeia o localizador.
 */
export function miaBookingTextKey(
  prefix: string,
  state: MiaBookingState,
  locator?: string | null,
): string {
  if (state === "issued" && locator) return `${prefix}_issued_locator`;
  return `${prefix}_${state}`;
}
