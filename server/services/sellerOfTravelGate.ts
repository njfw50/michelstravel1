/* Gate jurídico ÚNICO — seller of travel (auditoria Gates 5-7,
 * 27/dez/2026; lote "conserta tudo" 27/dez/2026 unificou a cópia
 * que vivia duplicada em legalCompliance.ts — lá ficou só re-export).
 *
 * A lei segue o estado de RESIDÊNCIA do comprador, não o escritório (NJ).
 * - WA e MD: BLOQUEADOS até registro próprio confirmado (fail-closed).
 * - CA, FL e HI: permitidos somente com cobertura Cruise Brothers
 *   confirmada. O padrão reflete o registro vigente (Cruise Brothers
 *   cobre seller-of-travel CA/FL/HI); a env SELLER_COVERAGE_CONFIRMED_STATES
 *   pode restringir (ex.: "FL,HI" bloqueia CA) — nunca ampliar WA/MD.
 * - Estado ausente ou que não é estado real dos EUA ("XX"): NÃO
 *   permitido (fail-closed). A rota só tolera ausência em modo teste;
 *   em live, sem residência válida não vende.
 * - Residência vale a do PERFIL cadastrado no servidor; o que o
 *   formulário declara é cruzado com o perfil — divergência em live
 *   é fail-closed (resolveSellerResidence). País primeiro: quem mora
 *   fora dos EUA não tem estado americano a declarar.
 * Número de registro nunca é inventado: só sai de env com número real.
 */
import { normalizeCountryCode, normalizeUsState } from "@shared/residence";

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
  const raw = typeof residenceState === "string" ? residenceState.trim() : "";
  if (!raw) {
    return { allowed: false, reason: "seller_residence_state_required", registrationNumber: null };
  }
  const st = normalizeUsState(raw);
  if (!st) {
    return { allowed: false, reason: "seller_residence_state_invalid", registrationNumber: null };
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

export interface ResidenceInput {
  country?: unknown;
  state?: unknown;
}

export interface SellerResidenceResult extends SellerGateResult {
  /** País/estado efetivos (perfil vence; declaração só supre ausência em teste). */
  country: string | null;
  state: string | null;
}

/**
 * Cruza a residência declarada no checkout com a do perfil cadastrado.
 * - Perfil é a fonte: país do perfil manda; estado só se país = US.
 * - Declarado divergente do perfil (país, ou estado dentro dos EUA):
 *   live = fail-closed; teste só bloqueia se algum lado cai em estado
 *   bloqueado/sem cobertura (nunca afrouxa o que já era barrado).
 * - Estado declarado inválido ("XX") com país US/ausente: barrado
 *   sempre. País declarado fora dos EUA: estado é província, ignorado.
 * - Ausência (sem perfil e sem declaração): live barra; teste mantém
 *   a tolerância que já existia (sem cobrança real).
 */
export function resolveSellerResidence(input: {
  profile: ResidenceInput;
  declared?: ResidenceInput;
  testMode: boolean;
  env?: SellerEnv;
}): SellerResidenceResult {
  const env = input.env ?? (process.env as SellerEnv);
  const profileCountry = normalizeCountryCode(input.profile.country);
  const profileState = normalizeUsState(input.profile.state);
  const declaredCountry = normalizeCountryCode(input.declared?.country);
  const declaredStateRaw = typeof input.declared?.state === "string"
    ? input.declared.state.trim() : "";
  const declaredState = normalizeUsState(declaredStateRaw);
  const declaredStateInvalid = !!declaredStateRaw && !declaredState
    && (!declaredCountry || declaredCountry === "US");

  const base = { country: profileCountry ?? declaredCountry, state: profileState ?? declaredState };
  const deny = (reason: string): SellerResidenceResult =>
    ({ allowed: false, reason, registrationNumber: null, ...base });

  if (declaredStateInvalid) return deny("seller_residence_state_invalid");

  const countryDiverges = !!profileCountry && !!declaredCountry
    && profileCountry !== declaredCountry;
  const stateDiverges = !!profileState && !!declaredState
    && profileState !== declaredState
    && (profileCountry === "US" || declaredCountry === "US"
      || (!profileCountry && !declaredCountry));
  if (countryDiverges || stateDiverges) {
    // Estado bloqueado de qualquer lado barra até em teste: declarar
    // NJ morando em WA (ou o inverso) nunca destrava a venda.
    for (const st of [profileState, declaredState]) {
      if (st && (profileCountry === "US" || declaredCountry === "US" || !profileCountry)) {
        const g = sellerGate(st, env);
        if (!g.allowed) return { ...g, ...base };
      }
    }
    if (!input.testMode) return deny("seller_residence_divergence");
    // Teste sem estado bloqueado: segue pela residência do perfil.
  }

  if (profileCountry && profileCountry !== "US") {
    return { allowed: true, reason: "ok_non_us_residence", registrationNumber: null, country: profileCountry, state: null };
  }
  if (profileCountry === "US") {
    if (profileState) {
      const g = sellerGate(profileState, env);
      return { ...g, country: "US", state: profileState };
    }
    if (!input.testMode) return deny("seller_residence_state_required");
    if (declaredState) {
      const g = sellerGate(declaredState, env);
      return { ...g, country: "US", state: declaredState };
    }
    return { allowed: true, reason: "ok_test_mode_no_state", registrationNumber: null, country: "US", state: null };
  }

  // Sem país no perfil: live não vende; teste usa o declarado (ou a
  // tolerância histórica de ausência, sem cobrança real).
  if (!input.testMode) return deny("seller_residence_country_required");
  if (declaredCountry && declaredCountry !== "US") {
    return { allowed: true, reason: "ok_non_us_residence", registrationNumber: null, country: declaredCountry, state: null };
  }
  if (declaredState) {
    const g = sellerGate(declaredState, env);
    return { ...g, country: declaredCountry ?? "US", state: declaredState };
  }
  return { allowed: true, reason: "ok_test_mode_no_state", registrationNumber: null, country: declaredCountry, state: null };
}

export const SELLER_BLOCKED_COPY = {
  pt: "Ainda não podemos concluir vendas para residentes deste estado. Fale com a Michel's Travel pelo WhatsApp para atendimento assistido.",
  en: "We cannot complete sales to residents of this state yet. Contact Michel's Travel on WhatsApp for assisted service.",
  es: "Todavía no podemos completar ventas a residentes de este estado. Contacta a Michel's Travel por WhatsApp para atención asistida.",
} as const;

/* Divergência/ausência/invalidade de residência: rótulo funcional
 * mínimo (não é copy de marketing). */
export const SELLER_RESIDENCE_COPY = {
  pt: "Confira o país e o estado de residência do seu cadastro para concluir a compra.",
  en: "Please check the country and state of residence on your account to complete this purchase.",
  es: "Revisa el país y el estado de residencia de tu cuenta para completar la compra.",
} as const;
