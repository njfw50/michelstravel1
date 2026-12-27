// Gate de provedores (presidente 21/dez/2026): registro extensível no
// painel, interruptor liga/desliga e variação teste/produção por provedor.
// Fail-closed: desligado não vende, sem chave não vende, teste nunca cobra
// real. Chamadas externas a qualquer provedor: fila única/cache/backoff
// (regra permanente) — este módulo só decide; quem chama serializa.
import { storage } from "../storage";
import { DEFAULT_PROVIDERS, validateProviderRegistry, providerGate, type ApiProvider, type ProviderGateResult } from "@shared/providers";

const keyPresent = (envName: string) => {
  const v = process.env[envName];
  return Boolean(v && v !== "undefined" && v !== "null");
};

export async function getProviderRegistry(): Promise<ApiProvider[]> {
  try {
    const settings: any = await storage.getSiteSettings();
    const stored = settings?.providerRegistry;
    if (Array.isArray(stored) && stored.length) {
      const valid = validateProviderRegistry(stored);
      if (valid.ok) return valid.providers;
    }
  } catch { /* degrada para o padrão fail-closed */ }
  return structuredClone(DEFAULT_PROVIDERS);
}

export async function saveProviderRegistry(input: unknown): Promise<{ ok: true; providers: ApiProvider[] } | { ok: false; error: string }> {
  const previous = await getProviderRegistry();
  const valid = validateProviderRegistry(input, previous);
  if (!valid.ok) return valid;
  // Ligar provedor exige chave do modo ativo presente — sem chave, não liga.
  for (const p of valid.providers) {
    if (p.enabled && !providerGate(p, keyPresent).canSell)
      return { ok: false, error: `${p.id}: cannot enable without ${p.mode} key (${p.mode === "test" ? p.testKeyEnv : p.productionKeyEnv}) configured` };
  }
  const settings: any = await storage.getSiteSettings();
  await storage.upsertSiteSettings({ ...(settings ?? {}), providerRegistry: valid.providers } as any);
  return valid;
}

/** Visão do painel: presença de chave por modo, nunca o valor. */
export async function providerPanelView() {
  const providers = await getProviderRegistry();
  return providers.map((p) => ({
    ...p,
    testKeyPresent: keyPresent(p.testKeyEnv),
    productionKeyPresent: keyPresent(p.productionKeyEnv),
    gate: providerGate(p, keyPresent),
  }));
}

export async function gateForProvider(id: string): Promise<ProviderGateResult> {
  const providers = await getProviderRegistry();
  return providerGate(providers.find((p) => p.id === id), keyPresent);
}
