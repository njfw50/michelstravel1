import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeNuiteeFlights, normalizeNuiteeHotels, normalizeNuiteeExperiences, extractPrebookPayment } from "./nuiteeNormalize";
import { mapNuiteeEvent } from "../nuiteeWebhookHandlers";

test("voo Nuitee normaliza p/ FlightOffer com id prefixado e preço embutido", async () => {
  process.env.NUITEE_EUR_USD_RATE = "1.08";
  const offers = await normalizeNuiteeFlights({ offers: [{ offerId: "abc", price: { total: 200 }, segments: [{ carrierCode: "AA", carrierName: "American", flightNumber: "AA1", departureTime: "2027-01-20T10:00:00", arrivalTime: "2027-01-20T13:00:00", originCode: "EWR", destinationCode: "MCO" }] }] }, { origin: "EWR", destination: "MCO", passengers: 1, international: true });
  assert.equal(offers.length, 1); assert.equal(offers[0].id, "offer:abc"); assert.equal(offers[0].checkoutMode, "direct");
  assert.ok(offers[0].price > 200, "preço embutido maior que base (margem+taxas)");
});
test("oferta sem preço/horário é descartada (fail-closed)", async () => {
  assert.equal((await normalizeNuiteeFlights({ offers: [{ offerId: "x" }] }, { origin: "EWR", destination: "MCO" })).length, 0);
});
test("hotel sem margem dupla: total da tarifa preservado", () => {
  const [h] = normalizeNuiteeHotels({ hotels: [{ hotelId: "h1", name: "Hotel", rates: [{ offerId: "r1", price: { total: 120 } }] }] });
  assert.equal(h.cheapestRate.total.amount, "120");
});
test("experiência margem uma vez", async () => {
  const [e] = await normalizeNuiteeExperiences([{ id: "t1", name: "Tour", price: 100 }]);
  assert.ok(e.price > 100 && e.price < 120);
});
test("prebook extrai ids irrecuperáveis", () => {
  assert.deepEqual(extractPrebookPayment({ prebookId: "p", transactionId: "t", secretKey: "s" }), { prebookId: "p", transactionId: "t", secretKey: "s", expiresAt: null, amountUsd: null, currency: null });
});
test("prebook extrai valor do PaymentIntent p/ conferência", () => {
  assert.equal(extractPrebookPayment({ prebookId: "p", amount: 341.5, currency: "USD" }).amountUsd, 341.5);
  assert.equal(extractPrebookPayment({ data: { prebookId: "p", pricing: { display: { total: "200.25", currency: "USD" } } } }).amountUsd, 200.25);
  // paymentIntent.amount segue o padrão Stripe: centavos.
  assert.equal(extractPrebookPayment({ prebookId: "p", paymentIntent: { amount: 34150, currency: "usd" } }).amountUsd, 341.5);
  assert.equal(extractPrebookPayment({ prebookId: "p", amount: 0 }).amountUsd, null);
  assert.equal(extractPrebookPayment({ prebookId: "p", amount: "abc" }).amountUsd, null);
});
test("webhook: flight.book.confirmed marca emitido; erro é atenção", () => {
  assert.deepEqual(mapNuiteeEvent("flight.book.confirmed"), { status: "confirmed", ticketStatus: "issued" });
  assert.deepEqual(mapNuiteeEvent("evento.desconhecido"), {});
  assert.equal(mapNuiteeEvent("booking.book_error").status, "attention");
  assert.equal(mapNuiteeEvent("booking.book.hotelConfirmationNumber").ticketStatus, "issued");
});
test("hotel shape real LiteAPI: roomTypes/offerRetailRate/resort fee", () => {
  const [h] = normalizeNuiteeHotels({ data: [{ hotelId: "lp1", roomTypes: [{ offerId: "off1", offerRetailRate: { amount: 217, currency: "USD" }, rates: [{ name: "King", boardName: "Room Only", retailRate: { total: [{ amount: 217, currency: "USD" }], taxesAndFees: [{ amount: 40, currency: "USD", included: false, description: "Resort fee" }] }, cancellationPolicies: { refundableTag: "RFN" } }] }] }],
    hotels: [{ id: "lp1", name: "Hotel Real", address: "1 Main St", main_photo: "https://x/y.jpg" }] });
  assert.equal(h.name, "Hotel Real"); assert.equal(h.cheapestRate.rateId, "off1");
  assert.equal(h.cheapestRate.total.amount, "217"); assert.equal(h.cheapestRate.resortFee.amount, "40");
  assert.equal(h.cheapestRate.freeCancellation, true);
});

test("voo shape oficial data[].journeys[].offers[] pricing.display.total, dedupe+sort", async () => {
  process.env.NUITEE_EUR_USD_RATE = "1.08";
  const seg = { carrierCode: "UA", carrierName: "United", flightNumber: "UA1", departureTime: "2027-01-15T08:00:00", arrivalTime: "2027-01-15T11:00:00", originCode: "EWR", destinationCode: "MCO" };
  const offers = await normalizeNuiteeFlights([{ journeys: [
    { legs: [{ segments: [seg] }], offers: [{ offerId: "b", pricing: { display: { total: 300 } } }, { offerId: "a", pricing: { display: { total: 200 } } }, { offerId: "a", pricing: { display: { total: 200 } } }] },
  ] }], { origin: "EWR", destination: "MCO", passengers: 1, international: true });
  assert.equal(offers.length, 2);
  assert.equal(offers[0].id, "offer:a");
  assert.equal(offers[0].slices[0].segments[0].originCode, "EWR");
});

test("sandbox: segments achatados ida+volta, companhia aninhada, duração calculada", async () => {
  process.env.NUITEE_EUR_USD_RATE = "1.08";
  const seg = (o: string, d: string, dep: string, arv: string, n: string) => ({ originCode: o, destinationCode: d, originName: o + " Airport", destinationName: d + " Airport", departureTime: dep, arrivalTime: arv, carrier: { marketingCode: "DL", marketingName: "Delta" }, flight: { marketingNumber: n }, duration: { iso8601: "PT2H41M", minutes: 161 } });
  const offers = await normalizeNuiteeFlights([{ journeys: [{ segments: [
    seg("EWR", "ATL", "2027-01-15T11:44:00", "2027-01-15T14:25:00", "1234"),
    seg("ATL", "MCO", "2027-01-15T15:30:00", "2027-01-15T17:05:00", "5678"),
    seg("MCO", "EWR", "2027-01-22T09:00:00", "2027-01-22T11:45:00", "9012"),
  ], offers: [{ offerId: "sb1", pricing: { display: { total: 214 } } }] }] }],
  { origin: "EWR", destination: "MCO", passengers: 1, international: false, legs: [{ origin: "EWR", destination: "MCO" }, { origin: "MCO", destination: "EWR" }] });
  assert.equal(offers.length, 1);
  assert.equal(offers[0].slices.length, 2, "ida e volta");
  assert.equal(offers[0].slices[0].segments.length, 2, "conexão ATL preservada");
  assert.equal(offers[0].destinationCode, "MCO");
  assert.equal(offers[0].airline, "Delta");
  assert.equal(offers[0].flightNumber, "DL1234");
  assert.equal(offers[0].duration, "PT5H21M");
  assert.equal(offers[0].slices[1].segments[0].flightNumber, "DL9012");
  assert.notEqual(offers[0].slices[0].segments[0].duration, "PT0M");
});
test("sandbox: ida+volta pedida, oferta só ida é descartada", async () => {
  const offers = await normalizeNuiteeFlights([{ journeys: [{ segments: [
    { originCode: "EWR", destinationCode: "MCO", departureTime: "2027-01-15T08:00:00", arrivalTime: "2027-01-15T11:00:00" },
  ], offers: [{ offerId: "sb2", pricing: { display: { total: 200 } } }] }] }],
  { origin: "EWR", destination: "MCO", legs: [{ origin: "EWR", destination: "MCO" }, { origin: "MCO", destination: "EWR" }] });
  assert.equal(offers.length, 0);
});
