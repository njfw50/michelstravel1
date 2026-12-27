import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PROVIDERS, validateProviderRegistry, providerGate, embeddedPriceUsd } from "./providers";

const has = (names: string[]) => (n: string) => names.includes(n);

test("Duffel fica e Nuitee entra ligada atrás do gate da chave", () => {
  assert.deepEqual(DEFAULT_PROVIDERS.map((p) => p.id), ["duffel", "nuitee"]);
  assert.equal(DEFAULT_PROVIDERS[1].enabled, true);
  assert.equal(DEFAULT_PROVIDERS[1].mode, "test");
});

test("cadastra outra companhia e recusa remover a Duffel", () => {
  const extra = [...DEFAULT_PROVIDERS, { id: "expedia-rapid", name: "Expedia Rapid", enabled: false, mode: "test" as const, testKeyEnv: "EXPEDIA_RAPID_TEST_KEY", productionKeyEnv: "EXPEDIA_RAPID_LIVE_KEY", checkout: "other" as const, verticals: ["flights"], tariffs: [] }];
  assert.equal(validateProviderRegistry(extra).ok, true);
  assert.equal(validateProviderRegistry(DEFAULT_PROVIDERS.slice(1)).ok, false);
});

test("tarifa bloqueada da Nuitee não muda pelo painel; margem da agência muda", () => {
  const tampered = structuredClone(DEFAULT_PROVIDERS);
  tampered[1].tariffs.find((t) => t.id === "nuitee_ticketing_fee")!.value = 0;
  assert.equal(validateProviderRegistry(tampered).ok, false);
  const ok = structuredClone(DEFAULT_PROVIDERS);
  ok[0].tariffs.find((t) => t.id === "agency_margin_percent")!.value = 10;
  assert.equal(validateProviderRegistry(ok).ok, true);
});

test("fail-closed: desligado/sem chave não vende; teste nunca cobra real", () => {
  const [duffel, nuitee] = DEFAULT_PROVIDERS;
  assert.equal(providerGate(nuitee, has([])).reason, "missing_key");
  assert.equal(providerGate(nuitee, has(["NUITEE_SANDBOX_API_KEY"])).canSell, true);
  assert.equal(providerGate(nuitee, has(["NUITEE_SANDBOX_API_KEY"])).chargesRealMoney, false);
  assert.equal(providerGate(duffel, has([])).reason, "missing_key");
  const gate = providerGate(duffel, has(["DUFFEL_API_TOKEN"]));
  assert.equal(gate.canSell, true);
  assert.equal(gate.chargesRealMoney, false);
});

test("preço embutido: base + taxa Nuitee + margem + taxa agência", () => {
  const { totalUsd, components } = embeddedPriceUsd({ baseFareUsd: 700, provider: DEFAULT_PROVIDERS[1], passengers: 1, international: true, eurUsdRate: 1.1 });
  assert.equal(components.nuitee_ticketing_fee, 7);
  assert.equal(components.agency_margin_percent, 59.5);
  assert.equal(components.agency_fee_intl_usd, 75);
  assert.equal(totalUsd, 841.5);
});
