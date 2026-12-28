/* Frente 2 (17/dez/2026): emissão fail-closed + documento do cliente. */
import { sliceBaggages } from "../server/services/duffel";
import { buildConfirmationHTML } from "../server/services/emailService";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean) => { cond ? pass++ : fail++; console.log(cond ? "ok  " : "FAIL", name); };

// Bagagem por perna: mínimo entre segmentos/passageiros, nunca a mais
const slice = { segments: [
  { passengers: [{ baggages: [{ type: "checked", quantity: 1 }, { type: "carry_on", quantity: 1 }] }] },
  { passengers: [{ baggages: [{ type: "checked", quantity: 0 }, { type: "carry_on", quantity: 1 }] }] },
]};
const bags = sliceBaggages(slice);
ok("bagagem perna checked = minimo 0", bags.find(b => b.type === "checked")?.quantity === 0);
ok("bagagem perna carry_on = 1", bags.find(b => b.type === "carry_on")?.quantity === 1);
ok("slice sem dados = vazio", sliceBaggages({ segments: [] }).length === 0);

// E-mail-documento: localizador + e-ticket + bagagem + regras
const html = buildConfirmationHTML({
  referenceCode: "MT-TESTE1", contactEmail: "cliente@example.com", totalPrice: "601.85",
  currency: "USD", status: "confirmed", createdAt: new Date().toISOString(),
  bookingReference: "ABC123", ticketNumbers: ["1234567890123"],
  passengerDetails: [{ givenName: "Maria", familyName: "Silva", type: "adult", email: "cliente@example.com" }],
  flightData: {
    airline: "United Airlines", conditions: {
      changeBeforeDeparture: { allowed: true, penaltyAmount: "50.00", penaltyCurrency: "USD" },
      refundBeforeDeparture: { allowed: false },
    },
    slices: [{ baggages: [{ type: "checked", quantity: 1 }, { type: "carry_on", quantity: 1 }],
      segments: [{ departureTime: "2027-01-25T18:34:00", arrivalTime: "2027-01-26T07:23:00",
        originCode: "EWR", destinationCode: "GRU", carrierName: "United Airlines", flightNumber: "UA123" }] }],
  },
});
ok("email tem localizador PNR", html.includes("Localizador (PNR)") && html.includes("ABC123"));
ok("email tem e-ticket", html.includes("E-ticket number") && html.includes("1234567890123"));
ok("email tem bagagem da perna", html.includes("Checked Baggage: 1") && html.includes("Carry-on Baggage: 1"));
ok("email tem regras da tarifa", html.includes("Fare Rules") && html.includes("Not allowed"));
ok("email sem marca de fornecedor", !/duffel|expedia/i.test(html));
ok("email tem total e contato agencia", html.includes("601.85") && html.includes("(862) 350-1161"));

// Sem bilhete verificado, o documento não inventa PNR/e-ticket
const html2 = buildConfirmationHTML({
  referenceCode: "MT-TESTE2", contactEmail: "c@example.com", totalPrice: "100.00",
  currency: "USD", status: "pending", createdAt: new Date().toISOString(),
  passengerDetails: [], flightData: { slices: [] },
});
ok("sem PNR nao inventa localizador", !html2.includes("Localizador (PNR)"));
ok("sem e-ticket nao inventa numero", !html2.includes("E-ticket number"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
