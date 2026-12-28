import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildCustomerCardPayment,
  customerCardGate,
  decideAgencyFee,
  deviceHeaders,
  splitCustomerCardTotal,
} from "./duffelCustomerCard";

const OPEN = { DUFFEL_CARD_APPROVED: "true", DUFFEL_CUSTOMER_CARD_ENABLED: "true" };
const READY = {
  amount: "96.72",
  currency: "USD",
  threeDSecureSessionId: "tds_123",
  threeDSecureStatus: "ready_for_payment",
};

test("gate fechado sem aprovação Duffel ou sem ordem do presidente", () => {
  assert.equal(customerCardGate({}).open, false);
  assert.equal(customerCardGate({ DUFFEL_CARD_APPROVED: "true" }).open, false);
  assert.equal(customerCardGate({ DUFFEL_CUSTOMER_CARD_ENABLED: "true" }).open, false);
  assert.equal(customerCardGate(OPEN).open, true);
  assert.throws(() => buildCustomerCardPayment(READY, {}), /blocked/);
});

test("3DS não pronto = ordem nunca tentada", () => {
  assert.throws(
    () => buildCustomerCardPayment({ ...READY, threeDSecureStatus: "failed" }, OPEN),
    /not ready_for_payment/,
  );
  assert.throws(
    () => buildCustomerCardPayment({ ...READY, threeDSecureSessionId: "" }, OPEN),
    /Missing three_d_secure_session_id/,
  );
});

test("payload cartão: valor exato da oferta, type card, sessão 3DS", () => {
  assert.deepEqual(buildCustomerCardPayment(READY, OPEN), {
    type: "card",
    amount: "96.72",
    currency: "USD",
    three_d_secure_session_id: "tds_123",
  });
  assert.throws(() => buildCustomerCardPayment({ ...READY, amount: "0" }, OPEN), /Invalid/);
  assert.throws(() => buildCustomerCardPayment({ ...READY, currency: "usd" }, OPEN), /Invalid/);
});

test("divisão: companhia exato, taxa agência separada, total exibido soma", () => {
  const split = splitCustomerCardTotal({
    offerAmount: "96.72",
    agencyFeeAmount: "75.00",
    currency: "USD",
  });
  assert.equal(split.supplierCharge.amount, "96.72");
  assert.equal(split.agencyFeeCharge.amount, "75.00");
  assert.equal(split.totalDisplayed, "171.72");
});

test("nunca cobrar sem emitir: taxa só com bilhete verificado", () => {
  assert.equal(
    decideAgencyFee({ orderCreated: false, ticketNumbers: [], issuanceFailed: false, feeCaptured: false }).action,
    "no_charge",
  );
  assert.equal(
    decideAgencyFee({ orderCreated: true, ticketNumbers: [], issuanceFailed: false, feeCaptured: false }).action,
    "hold_fee",
  );
  assert.equal(
    decideAgencyFee({ orderCreated: true, ticketNumbers: ["1234567890"], issuanceFailed: false, feeCaptured: false }).action,
    "capture_fee",
  );
  assert.equal(
    decideAgencyFee({ orderCreated: true, ticketNumbers: [], issuanceFailed: true, feeCaptured: true }).action,
    "refund_fee",
  );
  assert.equal(
    decideAgencyFee({ orderCreated: true, ticketNumbers: [], issuanceFailed: true, feeCaptured: false }).action,
    "no_charge",
  );
});

test("headers antifraude: IP/UA válidos passam, lixo é descartado", () => {
  assert.deepEqual(deviceHeaders({ ip: "93.184.216.34", userAgent: "Mozilla/5.0" }), {
    "x-duffel-device-ip": "93.184.216.34",
    "x-duffel-device-user-agent": "Mozilla/5.0",
  });
  assert.deepEqual(deviceHeaders({ ip: "not-an-ip!", userAgent: "" }), {});
  assert.deepEqual(deviceHeaders({}), {});
});
