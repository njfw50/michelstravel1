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
