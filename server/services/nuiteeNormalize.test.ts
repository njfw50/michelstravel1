import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeNuiteeFlights, normalizeNuiteeHotels, normalizeNuiteeExperiences, extractPrebookPayment } from "./nuiteeNormalize";
import { mapNuiteeEvent } from "../nuiteeWebhookHandlers";

test("voo Nuitee normaliza p/ FlightOffer com id prefixado e preço embutido", async () => {
  process.env.NUITEE_EUR_USD_RATE = "1.08";
  const offers = await normalizeNuiteeFlights({ offers: [{ offerId: "abc", price: { total: 200 }, segments: [{ carrierCode: "AA", carrierName: "American", flightNumber: "AA1", departureTime: "2027-01-20T10:00:00", arrivalTime: "2027-01-20T13:00:00", originCode: "EWR", destinationCode: "MCO" }] }] }, { origin: "EWR", destination: "MCO", passengers: 1, international: true });
  assert.equal(offers.length, 1); assert.equal(offers[0].id, "nuitee:abc"); assert.equal(offers[0].provider, "nuitee");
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
  assert.deepEqual(extractPrebookPayment({ prebookId: "p", transactionId: "t", secretKey: "s" }), { prebookId: "p", transactionId: "t", secretKey: "s", expiresAt: null });
});
test("webhook: confirmado não é emitido; erro é atenção", () => {
  assert.equal(mapNuiteeEvent("flight.book.confirmed").ticketStatus, undefined);
  assert.equal(mapNuiteeEvent("booking.book_error").status, "attention");
  assert.equal(mapNuiteeEvent("booking.book.hotelConfirmationNumber").ticketStatus, "issued");
});
