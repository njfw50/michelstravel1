// Registro extensível de provedores de API (ordem do presidente 21/dez/2026
// 19:23–19:24 EST): Duffel NÃO sai da estrutura; Nuitee entra; e o painel
// permite cadastrar OUTRAS companhias fornecedoras. Cada provedor tem nome,
// chaves teste/produção (só o NOME da variável de ambiente — valor nunca
// aqui, nunca no banco, nunca no chat), variação teste/produção,
// interruptor liga/desliga e tarifas próprias editáveis/bloqueadas.
// Fail-closed: desligado não vende, sem chave não vende, teste nunca cobra real.

export type ProviderMode = "test" | "production";
export type TariffOwner = "agency" | "provider";

export interface ProviderTariff {
  id: string;
  label: string;
  owner: TariffOwner; // agency = editável pelo presidente; provider = bloqueada
  kind: "percent" | "fixed_usd" | "fixed_eur" | "percent_clamped_eur";
  value: number; // percent: 8.5 = 8,5%; fixed: valor na moeda
  minEur?: number;
  maxEur?: number;
  note?: string;
}

export interface ApiProvider {
  id: string; // slug estável: duffel, nuitee, ...
  name: string;
  enabled: boolean; // interruptor do presidente
  mode: ProviderMode; // variação teste/produção por provedor
  testKeyEnv: string; // nome da env da chave de teste (ex.: DUFFEL_API_TOKEN)
  productionKeyEnv: string; // nome da env da chave de produção
  checkout: "stripe_direct" | "provider_merchant_of_record" | "other";
  verticals: string[]; // flights, hotels, experiences...
  tariffs: ProviderTariff[];
}

export const AGENCY_TARIFFS: ProviderTariff[] = [
  { id: "agency_margin_percent", label: "Margem da agência (%)", owner: "agency", kind: "percent", value: 8.5 },
  { id: "agency_fee_intl_usd", label: "Taxa agência voo internacional (US$/passageiro)", owner: "agency", kind: "fixed_usd", value: 75 },
  { id: "agency_fee_domestic_usd", label: "Taxa agência voo doméstico (US$/passageiro, até 4/reserva)", owner: "agency", kind: "fixed_usd", value: 40 },
  { id: "agency_net_margin_min", label: "Margem tarifa net mínima (%)", owner: "agency", kind: "percent", value: 10 },
  { id: "agency_net_margin_max", label: "Margem tarifa net máxima (%)", owner: "agency", kind: "percent", value: 15 },
];

export const DEFAULT_PROVIDERS: ApiProvider[] = [
  {
    id: "duffel",
    name: "Duffel",
    enabled: true,
    mode: "test",
    testKeyEnv: "DUFFEL_API_TOKEN",
    productionKeyEnv: "DUFFEL_LIVE_TOKEN",
    checkout: "stripe_direct", // Stripe recebe direto no fluxo Duffel (princípio restabelecido)
    verticals: ["flights", "stays"],
    tariffs: [...AGENCY_TARIFFS],
  },
  {
    id: "nuitee",
    name: "Nuitee / LiteAPI",
    enabled: true, // 22/dez/2026: chave sand_ no secret do preview; sem chave o gate fecha (missing_key), modo teste nunca cobra real
    mode: "test",
    testKeyEnv: "NUITEE_SANDBOX_API_KEY", // sand_
    productionKeyEnv: "NUITEE_PRODUCTION_API_KEY", // prod_
    checkout: "provider_merchant_of_record",
    verticals: ["flights", "hotels", "experiences"],
    tariffs: [
      ...AGENCY_TARIFFS,
      { id: "nuitee_ticketing_fee", label: "Taxa de emissão Nuitee (1%, mín €2, máx €10)", owner: "provider", kind: "percent_clamped_eur", value: 1, minEur: 2, maxEur: 10, note: "Bloqueada — só muda falando com a Nuitee" },
      { id: "nuitee_servicing_eur", label: "Servicing Nuitee (€/modificação)", owner: "provider", kind: "fixed_eur", value: 25, note: "Bloqueada — só muda falando com a Nuitee" },
    ],
  },
];

export function slugifyProviderId(name: string): string {
  return name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
}

/** Valida um registro vindo do painel. Tarifas do provedor são bloqueadas:
 *  o painel pode exibir, nunca alterar valor de tarifa owner=provider já
 *  existente; tarifas novas de provedor cadastrado entram como bloqueadas. */
export function validateProviderRegistry(input: unknown, previous: ApiProvider[] = DEFAULT_PROVIDERS): { ok: true; providers: ApiProvider[] } | { ok: false; error: string } {
  if (!Array.isArray(input) || input.length === 0) return { ok: false, error: "providers must be a non-empty array" };
  const seen = new Set<string>();
  const providers: ApiProvider[] = [];
  for (const raw of input as any[]) {
    const id = slugifyProviderId(String(raw?.id || raw?.name || ""));
    if (!id || seen.has(id)) return { ok: false, error: `invalid or duplicate provider id: ${id || "(empty)"}` };
    seen.add(id);
    if (raw.mode !== "test" && raw.mode !== "production") return { ok: false, error: `${id}: mode must be test|production` };
    const envName = /^[A-Z][A-Z0-9_]{2,63}$/;
    if (!envName.test(String(raw.testKeyEnv || "")) || !envName.test(String(raw.productionKeyEnv || "")))
      return { ok: false, error: `${id}: key env names must be UPPER_SNAKE_CASE (names only, never key values)` };
    const prev = previous.find((p) => p.id === id);
    const tariffs: ProviderTariff[] = [];
    for (const t of (Array.isArray(raw.tariffs) ? raw.tariffs : []) as any[]) {
      const value = Number(t?.value);
      if (!t?.id || !Number.isFinite(value) || value < 0) return { ok: false, error: `${id}: invalid tariff ${t?.id}` };
      const prevTariff = prev?.tariffs.find((x) => x.id === t.id);
      if (prevTariff?.owner === "provider" && value !== prevTariff.value)
        return { ok: false, error: `${id}: tariff ${t.id} is provider-blocked and cannot be changed in the panel` };
      tariffs.push({ ...t, value, owner: prevTariff?.owner ?? (t.owner === "provider" ? "provider" : "agency") });
    }
    providers.push({
      id,
      name: String(raw.name || id).slice(0, 80),
      enabled: raw.enabled === true,
      mode: raw.mode,
      testKeyEnv: String(raw.testKeyEnv),
      productionKeyEnv: String(raw.productionKeyEnv),
      checkout: ["stripe_direct", "provider_merchant_of_record", "other"].includes(raw.checkout) ? raw.checkout : "other",
      verticals: Array.isArray(raw.verticals) ? raw.verticals.map(String).slice(0, 12) : [],
      tariffs,
    });
  }
  // Duffel não sai da estrutura (ordem do presidente): pode desligar, não remover.
  if (!providers.some((p) => p.id === "duffel")) return { ok: false, error: "duffel cannot be removed from the structure (disable it instead)" };
  return { ok: true, providers };
}

export interface ProviderGateResult {
  canSell: boolean;
  reason: "ok" | "provider_disabled" | "missing_key" | "unknown_provider";
  mode: ProviderMode | null;
  chargesRealMoney: boolean; // só production + chave presente
}

/** Fail-closed: desligado não vende; sem chave do modo ativo não vende;
 *  modo teste nunca cobra real. keyPresent = presença da env, nunca o valor. */
export function providerGate(provider: ApiProvider | undefined, keyPresent: (envName: string) => boolean): ProviderGateResult {
  if (!provider) return { canSell: false, reason: "unknown_provider", mode: null, chargesRealMoney: false };
  if (!provider.enabled) return { canSell: false, reason: "provider_disabled", mode: provider.mode, chargesRealMoney: false };
  const env = provider.mode === "test" ? provider.testKeyEnv : provider.productionKeyEnv;
  if (!keyPresent(env)) return { canSell: false, reason: "missing_key", mode: provider.mode, chargesRealMoney: false };
  return { canSell: true, reason: "ok", mode: provider.mode, chargesRealMoney: provider.mode === "production" };
}

/** Preço de vitrine EMBUTIDO: tarifa base + taxa do provedor + margem da
 *  agência, um número só pro cliente, sem surpresa no checkout. */
export function embeddedPriceUsd(args: {
  baseFareUsd: number;
  provider: ApiProvider;
  passengers?: number;
  international?: boolean;
  eurUsdRate?: number; // câmbio explícito; sem câmbio, taxa em EUR não entra (fail-closed no chamador)
}): { totalUsd: number; components: Record<string, number> } {
  const pax = Math.max(1, args.passengers ?? 1);
  const components: Record<string, number> = { baseFareUsd: round2(args.baseFareUsd) };
  for (const t of args.provider.tariffs) {
    if (t.id === "agency_margin_percent") components[t.id] = round2((args.baseFareUsd * t.value) / 100);
    else if (t.id === "agency_fee_intl_usd" && args.international !== false) components[t.id] = round2(t.value * pax);
    else if (t.id === "agency_fee_domestic_usd" && args.international === false) components[t.id] = round2(t.value * Math.min(pax, 4));
    else if (t.kind === "percent_clamped_eur" && args.eurUsdRate) {
      const eur = Math.min(t.maxEur ?? Infinity, Math.max(t.minEur ?? 0, (args.baseFareUsd / args.eurUsdRate) * (t.value / 100)));
      components[t.id] = round2(eur * args.eurUsdRate);
    }
    // servicing só entra se modificação for selecionada — nunca na vitrine
  }
  const totalUsd = round2(Object.values(components).reduce((a, b) => a + b, 0));
  return { totalUsd, components };
}

function round2(n: number): number { return Math.round(n * 100) / 100; }
