import Stripe from "stripe";

/** Verificação pura de assinatura do webhook Stripe (sem rede/banco). */

export function isWebhookSecret(value: unknown): value is string {
  return typeof value === "string" && value.startsWith("whsec_") && value.length > 10;
}

/** Secrets vindos do ambiente (nunca logar os valores). */
export function envWebhookSecrets(env: NodeJS.ProcessEnv = process.env): string[] {
  const names = [
    "STRIPE_TEST_WEBHOOK_SECRET",
    "STRIPE_LIVE_WEBHOOK_SECRET",
    "STRIPE_WEBHOOK_SECRET",
  ];
  const secrets: string[] = [];
  for (const name of names) {
    const value = env[name]?.trim();
    if (isWebhookSecret(value) && !secrets.includes(value)) secrets.push(value);
  }
  return secrets;
}

/**
 * Verifica a assinatura tentando cada secret conhecido.
 * Retorna o evento verificado ou lança erro (fail-closed).
 * Puro e testável: nenhum acesso a rede/banco aqui.
 */
export function verifyStripeWebhookEvent(
  payload: Buffer,
  signature: string,
  secrets: string[],
): Stripe.Event {
  const candidates = [...new Set(secrets.filter(isWebhookSecret))];
  if (candidates.length === 0) {
    throw new Error("Stripe webhook: nenhum signing secret conhecido para verificar a entrega");
  }
  // constructEvent não usa a chave da API; placeholder só para instanciar.
  const stripe = new Stripe("sk_test_webhook_verify_only", {
    apiVersion: "2025-02-24.acacia" as any,
  });
  let lastError: Error | null = null;
  for (const secret of candidates) {
    try {
      return stripe.webhooks.constructEvent(payload, signature, secret);
    } catch (err: any) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError ?? new Error("Stripe webhook: assinatura inválida");
}

