import { test } from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import { envWebhookSecrets, verifyStripeWebhookEvent } from "./stripeWebhookVerify";

const stripe = new Stripe("sk_test_webhook_verify_only", {
  apiVersion: "2025-02-24.acacia" as any,
});

function signedEvent(secret: string, eventId = "evt_test_123") {
  const payload = JSON.stringify({
    id: eventId,
    type: "payment_intent.succeeded",
    livemode: false,
    data: { object: { id: "pi_test_123", metadata: { bookingId: "bk-1" } } },
  });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
  return { payload: Buffer.from(payload), signature };
}

test("evento de teste assinado cumpre mesmo com secret live/outra conta na frente", () => {
  // Regressão MT-H39RJ3: o secret único do sync era de outro modo/conta e
  // rejeitava a entrega de teste. Agora todos os conhecidos são tentados.
  const { payload, signature } = signedEvent("whsec_teste_da_conta_certa_123456");
  const event = verifyStripeWebhookEvent(payload, signature, [
    "whsec_live_de_outra_conta_123456",
    "whsec_manual_desconhecido_123456",
    "whsec_teste_da_conta_certa_123456",
  ]);
  assert.equal(event.id, "evt_test_123");
  assert.equal(event.type, "payment_intent.succeeded");
  assert.equal((event as any).livemode, false);
});

test("assinatura errada rejeita (fail-closed, sem fulfillment)", () => {
  const { payload, signature } = signedEvent("whsec_atacante_123456789012");
  assert.throws(
    () => verifyStripeWebhookEvent(payload, signature, ["whsec_teste_da_conta_certa_123456"]),
    /signature/i,
  );
});

test("payload adulterado depois de assinado rejeita", () => {
  const { payload, signature } = signedEvent("whsec_teste_da_conta_certa_123456");
  const tampered = Buffer.from(payload.toString().replace("bk-1", "bk-2"));
  assert.throws(
    () => verifyStripeWebhookEvent(tampered, signature, ["whsec_teste_da_conta_certa_123456"]),
    /signature/i,
  );
});

test("sem nenhum secret conhecido, rejeita em vez de aceitar", () => {
  const { payload, signature } = signedEvent("whsec_teste_da_conta_certa_123456");
  assert.throws(() => verifyStripeWebhookEvent(payload, signature, []), /nenhum signing secret/);
  assert.throws(
    () => verifyStripeWebhookEvent(payload, signature, ["nao-e-secret", ""]),
    /nenhum signing secret/,
  );
});

test("env: só whsec_ válido entra, sem duplicar", () => {
  const secrets = envWebhookSecrets({
    STRIPE_TEST_WEBHOOK_SECRET: "whsec_teste_123456789012",
    STRIPE_LIVE_WEBHOOK_SECRET: "whsec_live_1234567890123",
    STRIPE_WEBHOOK_SECRET: "whsec_teste_123456789012",
  } as NodeJS.ProcessEnv);
  assert.deepEqual(secrets, ["whsec_teste_123456789012", "whsec_live_1234567890123"]);
  assert.deepEqual(envWebhookSecrets({ STRIPE_WEBHOOK_SECRET: "lixo" } as any), []);
});
