import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getRequestUserId,
  hasBookingAccess,
  publicBooking,
  publicUser,
} from "./accountAccess";

const owned = {
  userId: "user-1",
  referenceCode: "MT-ABC123",
  contactEmail: "Cliente@Exemplo.com",
};
const guest = { userId: null, referenceCode: "MT-XYZ789", contactEmail: "guest@exemplo.com" };

test("getRequestUserId usa user.id da sessão passport (não só claims.sub)", () => {
  assert.equal(getRequestUserId({ id: "user-1" }), "user-1");
  assert.equal(getRequestUserId({ claims: { sub: "legado" } }), "legado");
  assert.equal(getRequestUserId({ id: "user-1", claims: { sub: "legado" } }), "user-1");
  assert.equal(getRequestUserId(null), null);
  assert.equal(getRequestUserId(undefined), null);
});

test("dono e admin acessam; outro usuário logado não", () => {
  assert.equal(hasBookingAccess({ userId: "user-1", booking: owned }), true);
  assert.equal(hasBookingAccess({ userId: "user-2", booking: owned }), false);
  assert.equal(hasBookingAccess({ userId: null, booking: owned }), false);
  assert.equal(hasBookingAccess({ userId: null, isAdmin: true, booking: owned }), true);
});

test("reserva de hóspede (userId nulo) não é pública: exige referência+e-mail", () => {
  assert.equal(hasBookingAccess({ userId: null, booking: guest }), false);
  assert.equal(hasBookingAccess({ userId: "user-1", booking: guest }), false);
  assert.equal(
    hasBookingAccess({
      userId: null,
      booking: guest,
      proof: { referenceCode: "mt-xyz789", contactEmail: " Guest@Exemplo.com " },
    }),
    true,
  );
  assert.equal(
    hasBookingAccess({
      userId: null,
      booking: guest,
      proof: { reference: "MT-XYZ789", email: "outro@exemplo.com" },
    }),
    false,
  );
  assert.equal(
    hasBookingAccess({
      userId: null,
      booking: guest,
      proof: { referenceCode: "MT-XYZ789" },
    }),
    false,
  );
});

test("prova de hóspede também vale para reserva com dono (consulta por código)", () => {
  assert.equal(
    hasBookingAccess({
      userId: null,
      booking: owned,
      proof: { referenceCode: "MT-ABC123", contactEmail: "cliente@exemplo.com" },
    }),
    true,
  );
});

test("publicBooking remove comissão e payment intent, mantém o resto", () => {
  const out = publicBooking({
    id: "b1",
    referenceCode: "MT-ABC123",
    contactEmail: "a@b.com",
    commissionRate: "0.085",
    commissionAmount: "10.00",
    stripePaymentIntentId: "pi_secret",
    totalPrice: "100.00",
  });
  assert.equal("commissionRate" in out, false);
  assert.equal("commissionAmount" in out, false);
  assert.equal("stripePaymentIntentId" in out, false);
  assert.equal(out.referenceCode, "MT-ABC123");
  assert.equal(out.totalPrice, "100.00");
});

test("publicUser nunca expõe passwordHash nem ids do Stripe/GitHub", () => {
  const out = publicUser({
    id: "user-1",
    email: "a@b.com",
    displayName: "Maria Silva Souza",
    phone: "555",
    profileImageUrl: null,
    role: "customer",
    isAdmin: false,
    githubId: "123",
    githubUsername: "maria",
    passwordHash: "$2a$12$hash",
    stripeCustomerId: "cus_x",
    stripeSubscriptionId: "sub_x",
    createdAt: "2026-01-01",
    updatedAt: "2026-01-02",
  }) as unknown as Record<string, unknown>;
  assert.equal("passwordHash" in out, false);
  assert.equal("stripeCustomerId" in out, false);
  assert.equal("stripeSubscriptionId" in out, false);
  assert.equal("githubId" in out, false);
  assert.equal(out.firstName, "Maria");
  assert.equal(out.lastName, "Silva Souza");
  assert.equal(publicUser(null), null);
});

test("publicBooking white-label: sem fornecedor, com checkoutMode/localizador neutros", () => {
  const out: any = publicBooking({
    id: "b2", referenceCode: "MT-XYZ789", provider: "nuitee",
    providerBookingId: "pb1", providerBookingReference: "ABC123",
    duffelOrderId: "ord1", duffelBookingReference: "DEF456",
    flightData: { provider: "nuitee", providerOfferId: "off1", origin: "EWR" },
  });
  assert.equal("provider" in out, false);
  assert.equal("providerBookingReference" in out, false);
  assert.equal("duffelOrderId" in out, false);
  assert.equal(out.checkoutMode, "direct");
  assert.equal(out.bookingReference, "ABC123");
  assert.equal("provider" in out.flightData, false);
  assert.equal(out.flightData.origin, "EWR");
  assert.ok(!JSON.stringify(out).includes("nuitee"));
});
