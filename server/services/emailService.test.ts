import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agencyFromAddress,
  buildConfirmationHTML,
  buildConfirmationSubject,
  buildConfirmationText,
  confirmationEmailState,
  isSmtpConfigured,
  realEmailTicketNumbers,
  sendBookingConfirmationEmail,
  type BookingEmailData,
} from "./emailService";

const base: BookingEmailData = {
  referenceCode: "MT-ABC123",
  contactEmail: "cliente@example.com",
  totalPrice: "92.70",
  currency: "USD",
  status: "confirmed",
  flightData: {
    airline: "United",
    flightNumber: "UA123",
    origin: "EWR",
    destination: "MCO",
    slices: [
      {
        originCode: "EWR",
        destinationCode: "MCO",
        baggages: [
          { type: "carry_on", quantity: 1 },
          { type: "checked", quantity: 1 },
        ],
        segments: [
          {
            originCode: "EWR",
            originCity: "Newark",
            destinationCode: "MCO",
            destinationCity: "Orlando",
            departureTime: "2027-01-20T08:00:00Z",
            arrivalTime: "2027-01-20T11:00:00Z",
            carrierName: "United",
            flightNumber: "UA123",
          },
        ],
      },
    ],
    conditions: {
      changeBeforeDeparture: { allowed: true, penaltyAmount: "75", penaltyCurrency: "USD" },
      refundBeforeDeparture: { allowed: false },
    },
  },
  passengerDetails: [{ givenName: "Maria", familyName: "Silva", type: "adult" }],
  createdAt: "2026-12-21T00:00:00Z",
  bookingReference: "XYZABC",
  ticketNumbers: ["0161234567890"],
  ticketStatus: "issued",
};

test("emitido só com status real: issued exige bilhete verificado", () => {
  assert.equal(confirmationEmailState(base), "issued");
  assert.equal(
    confirmationEmailState({ ...base, ticketStatus: "pending", ticketNumbers: [] }),
    "paid_pending_issuance",
  );
  assert.equal(
    confirmationEmailState({ ...base, status: "pending", ticketStatus: "pending", ticketNumbers: [] }),
    "awaiting",
  );
  assert.equal(confirmationEmailState({ ...base, status: "cancelled" }), "attention");
});

test("e-mail emitido PT: código MT, PNR, bilhete real, bagagem, contato da agência", () => {
  const html = buildConfirmationHTML(base);
  assert.match(html, /Bilhete emitido!/);
  assert.match(html, /MT-ABC123/);
  assert.match(html, /XYZABC/);
  assert.match(html, /0161234567890/);
  assert.match(html, /Bagagem despachada: 1/);
  assert.match(html, /contato@michelstravel\.com/);
  assert.match(html, /Total pago/);
  assert.doesNotMatch(html, /michelstravelus|gmail\.com|do not reply/i);
  assert.match(buildConfirmationSubject(base), /Bilhete emitido — MT-ABC123/);
});

test("pagamento sem emissão não promete bilhete emitido", () => {
  const pending = { ...base, ticketStatus: "pending", ticketNumbers: [] };
  const html = buildConfirmationHTML(pending);
  assert.match(html, /Pagamento confirmado/);
  assert.match(html, /emissão do bilhete ainda está em andamento/);
  assert.doesNotMatch(html, /Bilhete emitido!/);
});

test("pendente não vira confirmado nem total pago", () => {
  const awaiting = { ...base, status: "pending", ticketStatus: "pending", ticketNumbers: [] };
  const html = buildConfirmationHTML(awaiting);
  assert.match(html, /Reserva em andamento/);
  assert.match(html, /Total da reserva/);
  assert.doesNotMatch(html, /Total pago/);
});

test("número falso de teste nunca aparece, mas emissão real é afirmada", () => {
  const testTicket = { ...base, ticketNumbers: ["1"] };
  assert.deepEqual(realEmailTicketNumbers(["1", "0161234567890"]), ["0161234567890"]);
  const html = buildConfirmationHTML(testTicket);
  assert.match(html, /Bilhete emitido!/);
  assert.doesNotMatch(html, /Número do bilhete eletrônico/);
});

test("EN e ES traduzem título, assunto e total", () => {
  assert.match(buildConfirmationHTML({ ...base, language: "en" }), /Ticket issued!/);
  assert.match(buildConfirmationSubject({ ...base, language: "en" }), /Ticket issued/);
  assert.match(buildConfirmationHTML({ ...base, language: "es" }), /¡Billete emitido!/);
  assert.match(buildConfirmationText({ ...base, language: "es" }), /Total pagado/);
});

test("dados do cliente são escapados (sem injeção de HTML)", () => {
  const evil = {
    ...base,
    passengerDetails: [{ givenName: "<script>alert(1)</script>", familyName: "X", type: "adult" }],
  };
  const html = buildConfirmationHTML(evil);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});

test("remetente é a agência, nunca o login SMTP", () => {
  assert.equal(agencyFromAddress({ SMTP_USER: "pessoal@example.com" } as NodeJS.ProcessEnv), "contato@michelstravel.com");
  assert.equal(
    agencyFromAddress({ SMTP_FROM: "contato@michelstravel.com" } as NodeJS.ProcessEnv),
    "contato@michelstravel.com",
  );
});

test("sem SMTP: fail-closed, retorna false e registra pendência", async () => {
  const saved = { ...process.env };
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  try {
    assert.equal(isSmtpConfigured(), false);
    let pendency: unknown = null;
    const sent = await sendBookingConfirmationEmail(base, {
      onPendency: (p) => { pendency = p; },
    });
    assert.equal(sent, false);
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(
      { ...(pendency as object), at: undefined },
      { kind: "booking_confirmation", referenceCode: "MT-ABC123", reason: "smtp_not_configured", at: undefined },
    );
  } finally {
    process.env = saved;
  }
});
