import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BOLETO_ELIGIBLE_US_ACCOUNT,
  decideHold,
  decideRoute,
  holdExpiryNotice,
  methodFeeCents,
  paymentFlowGate,
  planSplit,
  transition,
} from "./paymentFlow";

const OPEN = { PAYMENT_FLOW_APPROVED: "true", STRIPE_METHODS_ENABLED: "true" };
const OPEN_TOTAL = { ...OPEN, STRIPE_TOTAL_ROUTE_APPROVED: "true" };

test("gate fechado sem ordem do presidente ou métodos desligados", () => {
  assert.equal(paymentFlowGate({}).open, false);
  assert.equal(paymentFlowGate(OPEN).open, true);
});

test("cartão único fica na rota Duffel; Klarna exige rota total aprovada", () => {
  assert.equal(decideRoute({ method: "card", splitCards: 1, payTotalViaStripe: false }, OPEN).route, "duffel_single_card");
  assert.throws(() => decideRoute({ method: "klarna", splitCards: 1, payTotalViaStripe: false }, OPEN), /not_approved/);
  assert.equal(decideRoute({ method: "klarna", splitCards: 1, payTotalViaStripe: false }, OPEN_TOTAL).route, "stripe_total");
});

test("split 2+ cartões exige rota total e soma exata", () => {
  assert.throws(() => decideRoute({ method: "card", splitCards: 2, payTotalViaStripe: false }, OPEN), /not_approved/);
  assert.deepEqual(planSplit({ totalCents: 100000, partsCents: [60000, 40000] }).partsCents, [60000, 40000]);
  assert.throws(() => planSplit({ totalCents: 100000, partsCents: [60000, 30000] }), /!=/);
  assert.throws(() => planSplit({ totalCents: 100000, partsCents: [99000, 1000] }), /at least/);
});

test("taxas: Klarna ~6%, cartão 2.9%+30, ACH com teto US$5", () => {
  assert.equal(methodFeeCents("klarna", 100000), 6020);
  assert.equal(methodFeeCents("card", 100000), 2930);
  assert.equal(methodFeeCents("us_bank_account", 100000), 500);
});

test("boleto não elegível em conta US", () => {
  assert.equal(BOLETO_ELIGIBLE_US_ACCOUNT, false);
});

test("estados: nunca emitir sem pagamento confirmado; falha emite reembolso", () => {
  assert.throws(() => transition("awaiting_payment", "issuing"), /Invalid/);
  assert.equal(transition("payment_confirmed", "issuing"), "issuing");
  assert.equal(transition("issuing", "refunding"), "refunding");
  assert.equal(transition("issued", "issued"), "issued");
});

test("hold: teto duro de 24h mesmo se a companhia der mais", () => {
  const now = new Date("2026-12-20T20:00:00Z");
  const d = decideHold({ airlineAllowsHold: true, airlineDeadline: new Date("2026-12-27T20:00:00Z"), priceGuaranteed: true, now });
  assert.equal(d.allowed, true);
  if (d.allowed) assert.equal(d.expiresAt.toISOString(), "2026-12-21T20:00:00.000Z");
});

test("hold: prazo da companhia menor que 24h prevalece; sem hold, sem reserva pra depois", () => {
  const now = new Date("2026-12-20T20:00:00Z");
  const d = decideHold({ airlineAllowsHold: true, airlineDeadline: new Date("2026-12-21T08:00:00Z"), priceGuaranteed: false, now });
  assert.equal(d.allowed, true);
  if (d.allowed) {
    assert.equal(d.expiresAt.toISOString(), "2026-12-21T08:00:00.000Z");
    assert.equal(d.priceGuaranteed, false);
  }
  assert.equal(decideHold({ airlineAllowsHold: false, airlineDeadline: null, priceGuaranteed: false, now }).allowed, false);
  assert.equal(decideHold({ airlineAllowsHold: true, airlineDeadline: new Date("2026-12-20T19:00:00Z"), priceGuaranteed: false, now }).allowed, false);
});

test("hold: aviso antes de expirar, sem cobrança sem confirmação", () => {
  const expiresAt = new Date("2026-12-21T20:00:00Z");
  assert.equal(holdExpiryNotice({ expiresAt, now: new Date("2026-12-21T17:00:00Z") }), "warn");
  assert.equal(holdExpiryNotice({ expiresAt, now: new Date("2026-12-21T20:00:01Z") }), "expire");
  assert.equal(holdExpiryNotice({ expiresAt, now: new Date("2026-12-21T10:00:00Z") }), "none");
});
