import { test } from "node:test";
import assert from "node:assert/strict";

// Sem chave no ambiente: gate fechado, nenhuma chamada externa acontece.
delete process.env.NUITEE_SANDBOX_API_KEY;
delete process.env.NUITEE_PRODUCTION_API_KEY;
delete process.env.NUITEE_WEBHOOK_SECRET;
delete process.env.NUITEE_WEBHOOK_SIGNING_SECRET;

const { nuiteeFlightRates, nuiteeHotelRates, nuiteeExperienceSearch, nuiteeExperiencePrebook, nuiteeEmbeddedPrice, verifyNuiteeWebhook, handleNuiteeWebhook, parseNuiteeWebhookEvent, clearNuiteeSearchCache } =
  await import("./nuitee");

test("fail-closed: sem chave/interruptor, Nuitee não chama a API", async () => {
  let called = false;
  const transport = async () => { called = true; return { status: 200, json: async () => ({ data: [] }) }; };
  const r = await nuiteeFlightRates({ legs: [] }, { transport });
  assert.equal(r.status, "provider_error");
  assert.equal(called, false);
});

test("preço embutido Nuitee: base + emissão clamp + margem + taxa agência", async () => {
  const price = await nuiteeEmbeddedPrice({ baseFareUsd: 700, passengers: 1, international: true, eurUsdRate: 1.1 });
  assert.ok(price);
  assert.equal(price!.components.nuitee_ticketing_fee, 7);
  assert.equal(price!.totalUsd, 700 + 7 + 59.5 + 75);
});

test("preço hotel Nuitee: margem já vem na tarifa, nunca cobra duas vezes", async () => {
  const price = await nuiteeEmbeddedPrice({ baseFareUsd: 200, vertical: "hotel", eurUsdRate: 1.1 });
  assert.ok(price);
  assert.equal(price!.totalUsd, 200);
});

test("webhook sem segredo configurado é recusado (fail-closed)", () => {
  assert.equal(verifyNuiteeWebhook({ "x-nuitee-webhook-secret": "qualquer" }), false);
});

test("hotel rates também respeita o gate fechado", async () => {
  clearNuiteeSearchCache();
  let called = false;
  const transport = async () => { called = true; return { status: 200, json: async () => ({ data: [] }) }; };
  const r = await nuiteeHotelRates({ checkin: "2027-01-10", checkout: "2027-01-12" }, { transport });
  assert.equal(r.status, "provider_error");
  assert.equal(called, false);
});

test("experiências também respeita o gate fechado (busca e prebook)", async () => {
  let called = false;
  const transport = async () => { called = true; return { status: 200, json: async () => ({ data: [] }) }; };
  assert.equal((await nuiteeExperienceSearch({ language: "pt", currency: "USD" }, { transport })).status, "provider_error");
  assert.equal((await nuiteeExperiencePrebook("tour1", {}, { transport })).status, "provider_error");
  assert.equal(called, false);
});

test("preço experiência: margem do painel uma vez, sem taxa de voo", async () => {
  const price = await nuiteeEmbeddedPrice({ baseFareUsd: 100, vertical: "experience" });
  assert.equal(price!.totalUsd, 108.5);
  assert.equal(price!.components.nuitee_ticketing_fee, undefined);
});

test("webhook: token oficial no header authorization, fail-closed sem ele", () => {
  process.env.NUITEE_WEBHOOK_SECRET = "token-de-teste";
  try {
    assert.equal(verifyNuiteeWebhook({ authorization: "token-de-teste" }), true);
    assert.equal(verifyNuiteeWebhook({ authorization: "errado" }), false);
    assert.equal(verifyNuiteeWebhook({}), false);
  } finally { delete process.env.NUITEE_WEBHOOK_SECRET; }
});

test("webhook: assinatura SHA-512 oficial (rawBody+secret+timestamp)", async () => {
  const { createHash } = await import("node:crypto");
  process.env.NUITEE_WEBHOOK_SIGNING_SECRET = "segredo-assinatura";
  try {
    const raw = Buffer.from(JSON.stringify({ event_id: "evt1", event_name: "flight.book.confirmed", sandbox: true, request: "bk1", response: JSON.stringify({ bookingId: "bk1", status: "CONFIRMED", clientReference: "MT-TEST" }) }));
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = createHash("sha512").update(Buffer.concat([raw, Buffer.from("segredo-assinatura" + ts)])).digest("hex");
    const headers = { "x-request-timestamp": ts, "x-request-signature": sig };
    const first = handleNuiteeWebhook(raw, headers);
    assert.equal(first.ok, true);
    if (first.ok) { assert.equal(first.duplicate, false); assert.equal(first.event.bookingId, "bk1"); assert.equal(first.event.status, "CONFIRMED"); }
    const again = handleNuiteeWebhook(raw, headers);
    assert.equal(again.ok && again.duplicate, true); // retry não reprocessa
    assert.equal(handleNuiteeWebhook(raw, { "x-request-timestamp": ts, "x-request-signature": "0".repeat(128) }).ok, false);
  } finally { delete process.env.NUITEE_WEBHOOK_SIGNING_SECRET; }
});

test("envelope webhook: request/response stringificados, só ids/status", () => {
  const e = parseNuiteeWebhookEvent({ event_id: "e2", event_name: "booking.book", sandbox: false, request: JSON.stringify({ bookingId: "h9" }), response: JSON.stringify({ status: "CONFIRMED" }) });
  assert.deepEqual(e, { eventId: "e2", eventName: "booking.book", sandbox: false, bookingId: "h9", clientReference: null, status: "CONFIRMED" });
});

// Item 6 (22/dez/2026): comissão de hotel fail-closed. Margem ausente,
// zero ou não-finita recusa a busca SEM chamar a Nuitee (sem margin no
// corpo valeria o padrão do dashboard, que pode ser 0%); margem válida
// do painel sobrescreve body.margin do chamador.
async function registryWithMargin(value: number | undefined) {
  const { DEFAULT_PROVIDERS } = await import("../../shared/providers");
  const registry = structuredClone(DEFAULT_PROVIDERS);
  const nuitee = registry.find((p) => p.id === "nuitee")!;
  nuitee.tariffs = nuitee.tariffs.filter((t) => t.id !== "agency_margin_percent");
  if (value !== undefined) {
    nuitee.tariffs.push({ id: "agency_margin_percent", label: "Margem da agência (%)", owner: "agency", kind: "percent", value });
  }
  return registry;
}

test("hotel rates fail-closed: margem ausente/0/não-finita não chama a Nuitee", async () => {
  for (const value of [undefined, 0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    clearNuiteeSearchCache();
    let called = false;
    const transport = async () => { called = true; return { status: 200, json: async () => ({ data: [] }) }; };
    const r = await nuiteeHotelRates(
      { checkin: "2027-01-10", checkout: "2027-01-12" },
      { transport, registry: await registryWithMargin(value) },
    );
    assert.equal(r.status, "provider_error", `margin=${String(value)}`);
    if (r.status === "provider_error") assert.equal(r.code, "missing_margin", `margin=${String(value)}`);
    assert.equal(called, false, `margin=${String(value)} não pode chamar a Nuitee`);
  }
});

test("hotel rates: margem do painel sobrescreve body.margin do chamador", async () => {
  clearNuiteeSearchCache();
  process.env.NUITEE_SANDBOX_API_KEY = "test-dummy-key-not-a-real-secret";
  try {
    let sentBody: any = null;
    const transport = async (_url: string, init: { body?: string }) => {
      sentBody = JSON.parse(init.body ?? "{}");
      return { status: 200, json: async () => ({ data: { hotels: [] } }) };
    };
    const r = await nuiteeHotelRates(
      { checkin: "2027-01-10", checkout: "2027-01-12", margin: 0 },
      { transport, registry: await registryWithMargin(8.5) },
    );
    assert.equal(r.status, "ok");
    assert.equal(sentBody.margin, 8.5);
  } finally {
    delete process.env.NUITEE_SANDBOX_API_KEY;
    clearNuiteeSearchCache();
  }
});

// Igor 30/dez/2026 — voos: legs, classificação, log allowlist, retry.
test("builder voos: legs OUTBOUND/INBOUND, raiz proibida fora, premium fail-closed", async () => {
  const { buildNuiteeFlightRatesBody } = await import("./nuitee");
  const body: any = buildNuiteeFlightRatesBody({ legs: [
    { origin: "EWR", destination: "MCO", date: "2027-01-15" },
    { origin: "MCO", destination: "EWR", date: "2027-01-22" }], adults: 1, cabinClass: "economy" });
  assert.equal(body.legs[0].direction, "OUTBOUND");
  assert.equal(body.legs[1].direction, "INBOUND");
  assert.equal(body.origin, undefined); assert.equal(body.departureDate, undefined);
  assert.equal(body.cabinClass, "Economy");
  assert.equal(buildNuiteeFlightRatesBody({ legs: [{ origin: "EWR", destination: "MCO", date: "2027-01-15" }], adults: 1, cabinClass: "premium_economy" }), null);
  assert.equal(buildNuiteeFlightRatesBody({ legs: [{ origin: "ewr", destination: "MCO", date: "2027-01-15" }], adults: 1 }), null);
});

test("classificação: 401/40301 produto, 40302 suspensa, 400 payload, 51099, 429, 5xx", async () => {
  const { classifyNuiteeFailure } = await import("./nuitee");
  assert.equal(classifyNuiteeFailure(401, null).code, "product_not_enabled");
  assert.equal(classifyNuiteeFailure(403, 40301).code, "product_not_enabled");
  assert.equal(classifyNuiteeFailure(403, 40302).code, "account_suspended");
  assert.equal(classifyNuiteeFailure(400, null).maxAttempts, 1);
  assert.equal(classifyNuiteeFailure(502, 51099).maxAttempts, 2);
  assert.equal(classifyNuiteeFailure(429, null).code, "rate_limited");
  assert.equal(classifyNuiteeFailure(503, null).retryable, true);
  assert.equal(classifyNuiteeFailure(null, null).code, "network_error");
});

test("mock 401 voos: 1 tentativa, breaker segura a 2ª, log allowlist sem PII", async () => {
  const { nuiteeFlightRates, clearNuiteeSearchCache } = await import("./nuitee");
  clearNuiteeSearchCache();
  process.env.NUITEE_SANDBOX_API_KEY = "chave-ficticia-teste";
  const logs: string[] = []; const orig = console.info;
  console.info = (...a: any[]) => logs.push(a.join(" "));
  try {
    let calls = 0;
    const transport = async () => { calls++; return { status: 401, json: async () => ({ error: { code: 401, key: "legs", message: "Nome Passageiro cartao 4111 chave-ficticia-teste" } }) }; };
    const input = { legs: [{ origin: "EWR", destination: "MCO", date: "2027-01-15" }], adults: 1, cabinClass: "economy" };
    const r1 = await nuiteeFlightRates(input, { transport });
    const r2 = await nuiteeFlightRates(input, { transport });
    assert.equal(r1.status, "provider_error"); if (r1.status === "provider_error") assert.equal(r1.code, "product_not_enabled");
    assert.equal(r2.status, "provider_error");
    assert.equal(calls, 1, "breaker: 2ª chamada não bate no upstream");
    const joined = logs.join("\n");
    assert.ok(joined.includes('"http_status_upstream":401'));
    assert.ok(joined.includes('"error_key":"legs"'));
    assert.ok(!joined.includes("4111") && !joined.includes("chave-ficticia") && !joined.includes("Passageiro"), "log sem PII/chave");
  } finally { console.info = orig; delete process.env.NUITEE_SANDBOX_API_KEY; clearNuiteeSearchCache(); }
});

test("mock 502: busca retenta até 3, mutação prebook não repete cega", async () => {
  const { nuiteeFlightRates, clearNuiteeSearchCache } = await import("./nuitee");
  const { nuiteeFlightPrebook } = await import("./nuitee");
  clearNuiteeSearchCache();
  process.env.NUITEE_SANDBOX_API_KEY = "chave-ficticia-teste";
  const orig = console.info; console.info = () => {};
  try {
    let searchCalls = 0;
    const tSearch = async () => { searchCalls++; return { status: 503, json: async () => ({ error: { code: 503 } }) }; };
    const r = await nuiteeFlightRates({ legs: [{ origin: "EWR", destination: "MCO", date: "2027-02-01" }], adults: 1 }, { transport: tSearch });
    assert.equal(r.status, "provider_error"); assert.equal(searchCalls, 3);
    let bookCalls = 0;
    const tBook = async () => { bookCalls++; return { status: 503, json: async () => ({ error: { code: 503 } }) }; };
    const b = await nuiteeFlightPrebook({ offerId: "x" }, { transport: tBook });
    assert.equal(b.status, "provider_error"); assert.equal(bookCalls, 1, "mutação sem retry cego");
  } finally { console.info = orig; delete process.env.NUITEE_SANDBOX_API_KEY; clearNuiteeSearchCache(); }
});

test("builder voos: criança/bebê contagem inválida não chama upstream", async () => {
  const { buildNuiteeFlightRatesBody } = await import("./nuitee");
  const leg = [{ origin: "EWR", destination: "MCO", date: "2027-01-15" }];
  assert.equal(buildNuiteeFlightRatesBody({ legs: leg, adults: 1, infants: 2 }), null);
  assert.equal(buildNuiteeFlightRatesBody({ legs: leg, adults: 1, children: -1 }), null);
  assert.equal(buildNuiteeFlightRatesBody({ legs: leg, adults: 1, children: 1.5 }), null);
  assert.equal(buildNuiteeFlightRatesBody({ legs: leg, adults: 2, children: 1, infants: 1 }), null, "contagem sem idade não passa");
  assert.ok(buildNuiteeFlightRatesBody({ legs: leg, adults: 2, children: 1, infants: 1, childAges: [7], infantAges: [1] }));
  assert.equal(buildNuiteeFlightRatesBody({ legs: [{ origin: "EWR", destination: "EWR", date: "2027-01-15" }], adults: 1 }), null);
  assert.equal(buildNuiteeFlightRatesBody({ legs: [{ origin: "EWR", destination: "MCO", date: "2027-02-30" }], adults: 1 }), null);
});

test("cache separa teste/produção: mesma busca, outro modo bate upstream", async () => {
  const { nuiteeFlightRates, clearNuiteeSearchCache } = await import("./nuitee");
  const { DEFAULT_PROVIDERS } = await import("../../shared/providers");
  clearNuiteeSearchCache();
  process.env.NUITEE_SANDBOX_API_KEY = "chave-ficticia-teste";
  process.env.NUITEE_PRODUCTION_API_KEY = "chave-ficticia-prod";
  const orig = console.info; console.info = () => {};
  try {
    let calls = 0;
    const transport = async () => { calls++; return { status: 200, json: async () => ({ data: [] }) }; };
    const input = { legs: [{ origin: "EWR", destination: "MCO", date: "2027-03-01" }], adults: 1 };
    const registryMode = (mode: "test" | "production") => {
      const registry = structuredClone(DEFAULT_PROVIDERS);
      registry.find((p) => p.id === "nuitee")!.mode = mode;
      return registry;
    };
    const t1 = await nuiteeFlightRates(input, { transport, registry: registryMode("test") });
    const t2 = await nuiteeFlightRates(input, { transport, registry: registryMode("test") });
    assert.equal(t1.status, "ok"); assert.equal(t2.status, "ok");
    assert.equal(calls, 1, "2ª busca teste sai do cache");
    const p1 = await nuiteeFlightRates(input, { transport, registry: registryMode("production") });
    assert.equal(p1.status, "ok");
    if (p1.status === "ok") assert.equal(p1.mode, "production");
    assert.equal(calls, 2, "produção não consome cache de teste");
    await nuiteeFlightRates(input, { transport, registry: registryMode("production") });
    assert.equal(calls, 2, "cache de produção também segura");
  } finally {
    console.info = orig;
    delete process.env.NUITEE_SANDBOX_API_KEY;
    delete process.env.NUITEE_PRODUCTION_API_KEY;
    clearNuiteeSearchCache();
  }
});

test("log do prebook: allowlist sem PII (nome/e-mail/cartão fora)", async () => {
  const { nuiteeFlightPrebook, clearNuiteeSearchCache } = await import("./nuitee");
  clearNuiteeSearchCache();
  process.env.NUITEE_SANDBOX_API_KEY = "chave-ficticia-teste";
  const logs: string[] = []; const orig = console.info;
  console.info = (...a: any[]) => logs.push(a.join(" "));
  try {
    const transport = async () => ({ status: 400, json: async () => ({ error: { code: 400, key: "passengers", message: "Maria Silva maria@exemplo.com 4111111111111111" } }) });
    const r = await nuiteeFlightPrebook({
      offerId: "oferta-secreta-123",
      contact: { email: "maria@exemplo.com" },
      passengers: [{ type: "adult", givenName: "Maria", familyName: "Silva", bornOn: "1990-01-01" }],
    }, { transport });
    assert.equal(r.status, "provider_error");
    const joined = logs.join("\n");
    assert.ok(joined.includes('"endpoint":"POST /flights/:id"'));
    for (const pii of ["Maria", "Silva", "maria@exemplo.com", "4111", "1990-01-01", "oferta-secreta", "chave-ficticia"])
      assert.ok(!joined.includes(pii), `log vazou ${pii}`);
  } finally { console.info = orig; delete process.env.NUITEE_SANDBOX_API_KEY; clearNuiteeSearchCache(); }
});
