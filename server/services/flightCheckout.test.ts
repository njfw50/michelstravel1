import { test } from "node:test";
import assert from "node:assert/strict";
import {
  rememberDirectFlightOffers, getDirectFlightSnapshot, clearDirectFlightSnapshots,
  validatePassengerAges, validPassengerCounts, extractVerifiedBaseUsd,
  runIdempotentPrebook, prebookPayloadHash, clearPrebookIdempotency, isBookingOwner,
  validSearchAges, parseAgesParam, runExclusiveBook,
  isInternationalRoute, airportCountry, checkPrebookAmount,
} from "./flightCheckout";
import { embeddedPriceUsd, DEFAULT_PROVIDERS } from "../../shared/providers";
import { effectiveSellerTestMode } from "./sellerGateRequest";
import { api } from "../../shared/routes";

const offer: any = {
  id: "offer:abc", checkoutMode: "direct", offerRef: "abc",
  airline: "United", flightNumber: "UA1",
  departureTime: "2027-01-15T08:00:00", arrivalTime: "2027-01-15T11:00:00",
  duration: "PT3H", price: 341.5, currency: "USD", stops: 0,
  originCode: "EWR", destinationCode: "MCO", cabinClass: "economy",
  slices: [
    { duration: "PT3H", originCode: "EWR", originCity: null, destinationCode: "MCO", destinationCity: null,
      segments: [{ segmentId: "s1", carrierCode: "UA", carrierName: "United", flightNumber: "UA1", aircraftType: null, departureTime: "2027-01-15T08:00:00", arrivalTime: "2027-01-15T11:00:00", duration: "PT3H", originCode: "EWR", originName: "EWR", originCity: null, originTerminal: null, destinationCode: "MCO", destinationName: "MCO", destinationCity: null, destinationTerminal: null }] },
    { duration: "PT3H", originCode: "MCO", originCity: null, destinationCode: "EWR", destinationCity: null,
      segments: [{ segmentId: "s2", carrierCode: "UA", carrierName: "United", flightNumber: "UA2", aircraftType: null, departureTime: "2027-01-22T08:00:00", arrivalTime: "2027-01-22T11:00:00", duration: "PT3H", originCode: "MCO", originName: "MCO", originCity: null, originTerminal: null, destinationCode: "EWR", destinationName: "EWR", destinationCity: null, destinationTerminal: null }] },
  ],
};

test("snapshot: oferta exata + modo fixados; expirada não substitui", async () => {
  clearDirectFlightSnapshots();
  const now = Date.now();
  rememberDirectFlightOffers([offer], { mode: "test", adults: 1, children: 1, infants: 1, international: true }, now);
  const snap = await getDirectFlightSnapshot("offer:abc", now + 1000);
  assert.equal(snap?.offer.id, "offer:abc");
  assert.equal(snap?.mode, "test");
  assert.equal(snap?.displayedTotalUsd, 341.5);
  assert.equal(snap?.lastTravelDate, "2027-01-22");
  assert.equal(await getDirectFlightSnapshot("offer:outra", now + 1000), null);
  assert.equal(await getDirectFlightSnapshot("offer:abc", now + 16 * 60_000), null, "TTL expirado = ausente");
});

test("idades: bebê <2, criança 2–11, adulto ≥12 na última data de viagem", () => {
  const expected = { adults: 1, children: 1, infants: 1 };
  const ok = [
    { type: "adult", bornOn: "1990-05-01" },
    { type: "child", bornOn: "2018-01-22" }, // faz 9 na volta
    { type: "infant_without_seat", bornOn: "2025-01-23" }, // 1 ano na volta (faz 2 depois)
  ];
  assert.equal(validatePassengerAges(ok, expected, "2027-01-22").ok, true);
  // Bebê que faz 2 anos até a volta não é bebê sem assento.
  assert.equal(validatePassengerAges([ok[0], ok[1], { type: "infant_without_seat", bornOn: "2025-01-22" }], expected, "2027-01-22").ok, false);
  // Criança de 12 e adulto de 11 não passam; data inexistente também não.
  assert.equal(validatePassengerAges([ok[0], { type: "child", bornOn: "2015-01-22" }, ok[2]], expected, "2027-01-22").ok, false);
  assert.equal(validatePassengerAges([{ type: "adult", bornOn: "2015-06-01" }, ok[1], ok[2]], expected, "2027-01-22").ok, false);
  assert.equal(validatePassengerAges([ok[0], { type: "child", bornOn: "2020-02-30" }, ok[2]], expected, "2027-01-22").ok, false);
  // Composição diferente da precificada não passa.
  assert.equal(validatePassengerAges([ok[0], ok[1]], expected, "2027-01-22").ok, false);
  assert.equal(validPassengerCounts(1, 0, 2), false, "bebê > adulto");
  assert.equal(validPassengerCounts(2, 1, 1), true);
  assert.equal(validPassengerCounts(1.5, 0, 0), false);
  assert.equal(validPassengerCounts(9, 1, 0), false, "total > 9");
});

test("preço reconferido: só base upstream USD legível; resto fail-closed", () => {
  assert.equal(extractVerifiedBaseUsd({ pricing: { display: { total: 200, currency: "USD" } } }), 200);
  assert.equal(extractVerifiedBaseUsd({ data: { offers: [{ pricing: { display: { total: "150.25" } } }] } }), 150.25);
  assert.equal(extractVerifiedBaseUsd({ pricing: { display: { total: 200, currency: "EUR" } } }), null);
  assert.equal(extractVerifiedBaseUsd({ status: "ok" }), null);
  assert.equal(extractVerifiedBaseUsd(null), null);
});

test("idempotência prebook: concorrente/retry = 1 execução; conflito 409; erro não cacheia", async () => {
  clearPrebookIdempotency();
  let runs = 0;
  const run = async () => { runs++; await new Promise((r) => setTimeout(r, 10)); return { status: 200, body: { bookingId: "b1" } }; };
  const hash = prebookPayloadHash({ offer: "abc" });
  const [a, b] = await Promise.all([
    runIdempotentPrebook("u1:key", hash, run),
    runIdempotentPrebook("u1:key", hash, run),
  ]);
  assert.equal(runs, 1);
  assert.deepEqual(a, b);
  const retry = await runIdempotentPrebook("u1:key", hash, run);
  assert.equal(runs, 1, "retry devolve a mesma resposta");
  assert.deepEqual(retry.body, { bookingId: "b1" });
  const conflict = await runIdempotentPrebook("u1:key", prebookPayloadHash({ offer: "xyz" }), run);
  assert.equal(conflict.status, 409);
  assert.equal(runs, 1);
  let fails = 0;
  const failRun = async () => { fails++; return { status: 502, body: { error: "x" } }; };
  await runIdempotentPrebook("u1:key2", hash, failRun);
  await runIdempotentPrebook("u1:key2", hash, failRun);
  assert.equal(fails, 2, "falha não trava retry legítimo");
});

test("dono no book: só o dono emite", () => {
  assert.equal(isBookingOwner({ userId: "u1" }, "u1"), true);
  assert.equal(isBookingOwner({ userId: "u1" }, "u2"), false);
  assert.equal(isBookingOwner({ userId: null }, "u1"), false);
  assert.equal(isBookingOwner({ userId: "u1" }, null), false);
});

test("schema da busca não apaga checkoutMode/offerRef", () => {
  const parsed = api.flights.search.responses[200].parse({
    status: "ok", offers: [offer], offerRequestId: null, liveMode: false, testMode: true,
  });
  assert.equal(parsed.offers[0].checkoutMode, "direct");
  assert.equal(parsed.offers[0].offerRef, "abc");
});

test("idades na busca: contagem sem idade não passa", () => {
  assert.equal(validSearchAges([], [], 1, 0), false);
  assert.equal(validSearchAges([5], [], 1, 0), true);
  assert.equal(validSearchAges([1], [], 1, 0), false);
  assert.equal(validSearchAges([12], [], 1, 0), false);
  assert.equal(validSearchAges([], [0], 0, 1), true);
  assert.equal(validSearchAges([], [2], 0, 1), false);
  assert.equal(validSearchAges([5, 7], [], 1, 0), false);
  assert.deepEqual(parseAgesParam("[5,7]"), [5, 7]);
  assert.deepEqual(parseAgesParam("5,7"), [5, 7]);
  assert.equal(parseAgesParam("cinco"), null);
  assert.deepEqual(parseAgesParam(undefined), []);
});

test("prebook: nascimento confere a idade precificada, não só o tipo", async () => {
  const expected = { adults: 1, children: 1, infants: 1, childAges: [5], infantAges: [1] };
  const base = [
    { type: "adult", bornOn: "1990-01-01" },
    { type: "child", bornOn: "2021-06-01" },
    { type: "infant_without_seat", bornOn: "2025-06-01" },
  ];
  assert.equal(validatePassengerAges(base, expected, "2027-01-15").ok, true);
  const swapped = [base[0], { type: "child", bornOn: "2017-06-01" }, base[2]];
  assert.equal(validatePassengerAges(swapped, expected, "2027-01-15").ok, false, "criança de 9 com preço de 5");
  assert.equal(validatePassengerAges([{ type: "adult" }], { adults: 1, children: 0, infants: 0 }, "2027-01-15").ok, false);
});

test("idempotência: duplo clique com chave nova em voo = 1 prebook", async () => {
  clearPrebookIdempotency();
  let runs = 0;
  const run = async () => { runs++; await new Promise((r) => setTimeout(r, 15)); return { status: 200, body: { bookingId: "b9" } }; };
  const hash = prebookPayloadHash({ userId: "u9", offerRef: "abc" });
  const [a, b] = await Promise.all([
    runIdempotentPrebook("u9:key-1", hash, run),
    runIdempotentPrebook("u9:key-2", hash, run),
  ]);
  assert.equal(runs, 1);
  assert.equal(a.body.bookingId, "b9"); assert.equal(b.body.bookingId, "b9");
});

test("trava do book: concorrente serializa, emite uma vez", async () => {
  let emitted = 0; let inside = 0; let maxInside = 0;
  const book = () => runExclusiveBook("booking-1", async () => {
    inside++; maxInside = Math.max(maxInside, inside);
    await new Promise((r) => setTimeout(r, 10));
    if (emitted === 0) emitted++;
    inside--;
    return emitted;
  });
  assert.deepEqual(await Promise.all([book(), book(), book()]), [1, 1, 1]);
  assert.equal(maxInside, 1);
});

test("modo teste: sandbox alcançável; live só site+provedor produção", () => {
  assert.equal(effectiveSellerTestMode(true, true), true);
  assert.equal(effectiveSellerTestMode(false, false), true);
  assert.equal(effectiveSellerTestMode(false, true), false);
  assert.equal(effectiveSellerTestMode(true, false), true);
  assert.equal(effectiveSellerTestMode(false, undefined), false);
});

test("escopo da rota: doméstico x internacional pelo país real", () => {
  assert.equal(isInternationalRoute([{ origin: "EWR", destination: "MCO" }]), false, "EWR→MCO doméstico");
  assert.equal(isInternationalRoute([
    { origin: "EWR", destination: "MCO" }, { origin: "MCO", destination: "EWR" },
  ]), false, "ida e volta doméstica");
  assert.equal(isInternationalRoute([{ origin: "GRU", destination: "GIG" }]), false, "doméstico BR");
  assert.equal(isInternationalRoute([{ origin: "EWR", destination: "SJU" }]), false, "território US = doméstico");
  assert.equal(isInternationalRoute([{ origin: "EWR", destination: "GIG" }]), true);
  assert.equal(isInternationalRoute([{ origin: "ewr", destination: " gru " }]), true, "caixa/espaço normalizados");
  assert.equal(isInternationalRoute([
    { origin: "EWR", destination: "MCO" }, { origin: "MCO", destination: "CUN" },
  ]), true, "multi-city com trecho cruzando fronteira");
  assert.equal(isInternationalRoute([
    { origin: "GRU", destination: "GIG" }, { origin: "EWR", destination: "MCO" },
  ]), true, "viagem em dois países");
  assert.equal(isInternationalRoute([{ origin: "EWR", destination: "XXX" }]), true, "desconhecido = internacional (conservador)");
  assert.equal(isInternationalRoute([]), true);
  assert.equal(airportCountry("MCO"), "US");
  assert.equal(airportCountry("GIG"), "BR");
  assert.equal(airportCountry(""), null);
});

test("taxa pela fórmula existente: doméstico US$40 teto 4, internacional US$75/pax", () => {
  const nuitee = DEFAULT_PROVIDERS[1];
  const domestic6 = embeddedPriceUsd({ baseFareUsd: 200, provider: nuitee, passengers: 6, international: isInternationalRoute([{ origin: "EWR", destination: "MCO" }]), eurUsdRate: 1.1 });
  assert.equal(domestic6.components.agency_fee_domestic_usd, 160, "40 x min(6,4)");
  assert.equal(domestic6.components.agency_fee_intl_usd, undefined);
  const intl6 = embeddedPriceUsd({ baseFareUsd: 200, provider: nuitee, passengers: 6, international: isInternationalRoute([{ origin: "EWR", destination: "GIG" }]), eurUsdRate: 1.1 });
  assert.equal(intl6.components.agency_fee_intl_usd, 450, "75 x 6, sem teto");
  assert.equal(intl6.components.agency_fee_domestic_usd, undefined);
});

test("snapshot guarda o escopo doméstico p/ o prebook reconferir igual", () => {
  clearDirectFlightSnapshots();
  const now = Date.now();
  rememberDirectFlightOffers([offer], { mode: "test", adults: 2, children: 0, infants: 0, international: isInternationalRoute([{ origin: "EWR", destination: "MCO" }]) }, now);
  assert.equal(await getDirectFlightSnapshot("offer:abc", now + 1000)?.international, false);
});

test("valor do PaymentIntent x total confirmado: divergência fail-closed", () => {
  assert.deepEqual(checkPrebookAmount(341.5, "USD", 341.5), { ok: true });
  assert.deepEqual(checkPrebookAmount(341.51, "usd", 341.5), { ok: true }, "tolerância de 1 centavo");
  assert.deepEqual(checkPrebookAmount(341.5, null, 341.5), { ok: true }, "moeda ausente com valor igual");
  assert.deepEqual(checkPrebookAmount(400, "USD", 341.5), { ok: false, code: "prebook_amount_mismatch" });
  assert.deepEqual(checkPrebookAmount(341.52, "USD", 341.5), { ok: false, code: "prebook_amount_mismatch" });
  assert.deepEqual(checkPrebookAmount(null, "USD", 341.5), { ok: false, code: "prebook_amount_unverified" }, "sem valor legível não cobra");
  assert.deepEqual(checkPrebookAmount(0, "USD", 341.5), { ok: false, code: "prebook_amount_unverified" });
  assert.deepEqual(checkPrebookAmount(341.5, "EUR", 341.5), { ok: false, code: "prebook_amount_unverified" }, "moeda ≠ USD");
});
