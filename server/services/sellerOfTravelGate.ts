/* Gate jurídico — seller of travel (auditoria Gates 5-7, 27/dez/2026).
 *
 * A lei segue o estado de RESIDÊNCIA do comprador, não o escritório (NJ).
 * - WA e MD: BLOQUEADOS até registro próprio confirmado (fail-closed).
 * - CA, FL e HI: permitidos somente com cobertura Cruise Brothers
 *   confirmada. O padrão reflete o registro vigente (Cruise Brothers
 *   cobre seller-of-travel CA/FL/HI); a env SELLER_COVERAGE_CONFIRMED_STATES
 *   pode restringir (ex.: "FL,HI" bloqueia CA) — nunca ampliar WA/MD.
 * - Estado ausente/inválido: NÃO permitido (fail-closed). A rota só
 *   tolera ausência em modo teste; em live, sem estado não vende.
 * Número de registro nunca é inventado: só sai de env com número real.
 */

export const SELLER_BLOCKED_STATES = ["WA", "MD"] as const;
export const SELLER_COVERED_STATES = ["CA", "FL", "HI"] as const;

export interface SellerEnv {
  SELLER_COVERAGE_CONFIRMED_STATES?: string; // ex.: "CA,FL,HI"
  SELLER_REGISTRATION_NUMBERS?: string; // ex.: "CA:CST-0000000,FL:ST-00000"
}

export interface SellerGateResult {
  allowed: boolean;
  reason: string;
  registrationNumber: string | null;
}

export function sellerGate(
  residenceState: unknown,
  env: SellerEnv = process.env as SellerEnv,
): SellerGateResult {
  const st = typeof residenceState === "string" ? residenceState.trim().toUpperCase() : "";
  if (!/^[A-Z]{2}$/.test(st)) {
    return { allowed: false, reason: "seller_residence_state_required", registrationNumber: null };
  }
  if ((SELLER_BLOCKED_STATES as readonly string[]).includes(st)) {
    return { allowed: false, reason: `seller_registration_pending_${st}`, registrationNumber: null };
  }
  const covered = new Set(
    (env.SELLER_COVERAGE_CONFIRMED_STATES ?? SELLER_COVERED_STATES.join(","))
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean),
  );
  if ((SELLER_COVERED_STATES as readonly string[]).includes(st) && !covered.has(st)) {
    return { allowed: false, reason: `seller_coverage_unconfirmed_${st}`, registrationNumber: null };
  }
  const numbers = new Map(
    (env.SELLER_REGISTRATION_NUMBERS ?? "")
      .split(",")
      .map((pair) => pair.split(":").map((s) => s.trim()))
      .filter(([k, v]) => k && v)
      .map(([k, v]) => [k.toUpperCase(), v] as const),
  );
  return { allowed: true, reason: "ok", registrationNumber: numbers.get(st) ?? null };
}

export const SELLER_BLOCKED_COPY = {
  pt: "Ainda não podemos concluir vendas para residentes deste estado. Fale com a Michel's Travel pelo WhatsApp para atendimento assistido.",
  en: "We cannot complete sales to residents of this state yet. Contact Michel's Travel on WhatsApp for assisted service.",
  es: "Todavía no podemos completar ventas a residentes de este estado. Contacta a Michel's Travel por WhatsApp para atención asistida.",
} as const;
