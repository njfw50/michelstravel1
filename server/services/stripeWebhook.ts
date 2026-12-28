import { getPool, isDatabaseConfigured } from "../db";
import { getUncachableStripeClient } from "../stripeClient";
import { envWebhookSecrets, isWebhookSecret } from "./stripeWebhookVerify";
export { envWebhookSecrets, verifyStripeWebhookEvent } from "./stripeWebhookVerify";

/**
 * Webhook Stripe — verificação própria, sem depender do secret único do
 * stripe-replit-sync.
 *
 * Causa do webhook de teste nunca cumprir (0/3 em 18/dez + MT-H39RJ3):
 * a verificação era delegada ao `sync.processWebhook`, que valida a
 * assinatura com UM secret guardado no banco (o do webhook gerenciado
 * criado primeiro — live/outra conta). Evento de teste assinado com outro
 * secret era rejeitado (400) e a reserva ficava pending se o cliente
 * fechasse a aba. E o endpoint manual criado no Dashboard tem secret que
 * o servidor nunca conheceu.
 *
 * Correção:
 * 1. No boot, garantir um endpoint NOSSO para a URL pública usando a chave
 *    do modo ativo (teste hoje): se já registramos um endpoint para
 *    (livemode, url), reusar; senão criar via API e guardar o signing
 *    secret na tabela `stripe_webhook_endpoints` (nunca logado/retornado).
 * 2. Na entrega, tentar TODOS os secrets conhecidos (nossa tabela, env
 *    STRIPE_TEST/LIVE_WEBHOOK_SECRET, STRIPE_WEBHOOK_SECRET legado e
 *    qualquer whsec_ na tabela gerenciada do sync) com constructEvent.
 *    Só cumpre se alguma assinatura conferir — fail-closed.
 * 3. O sync de dados do stripe-replit-sync vira best-effort depois da
 *    verificação própria: erro dele não derruba o fulfillment.
 */

export const STRIPE_WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "checkout.session.expired",
  "payment_intent.succeeded",
  "payment_intent.payment_failed",
] as const;

const TABLE_SQL = `
CREATE TABLE IF NOT EXISTS stripe_webhook_endpoints (
  id SERIAL PRIMARY KEY,
  livemode BOOLEAN NOT NULL,
  url TEXT NOT NULL,
  endpoint_id TEXT NOT NULL,
  signing_secret TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (livemode, url)
)`;

/** Todos os secrets conhecidos: nossa tabela + env + tabela gerenciada do sync. */
export async function collectKnownWebhookSecrets(): Promise<string[]> {
  const secrets = envWebhookSecrets();
  if (!isDatabaseConfigured()) return secrets;
  const pool = getPool();
  try {
    await pool.query(TABLE_SQL);
    const ours = await pool.query(
      "SELECT signing_secret FROM stripe_webhook_endpoints",
    );
    for (const row of ours.rows) {
      if (isWebhookSecret(row.signing_secret) && !secrets.includes(row.signing_secret)) {
        secrets.push(row.signing_secret);
      }
    }
  } catch (err: any) {
    console.warn("[STRIPE WEBHOOK] Falha lendo secrets registrados:", err?.message);
  }
  // Tabela do stripe-replit-sync (schema stripe ou public, nome pode variar):
  // qualquer valor whsec_ guardado lá também é candidato legítimo.
  for (const table of ["stripe._managed_webhooks", "public._managed_webhooks"]) {
    try {
      const res = await pool.query(`SELECT * FROM ${table} LIMIT 20`);
      for (const row of res.rows) {
        for (const value of Object.values(row)) {
          if (isWebhookSecret(value) && !secrets.includes(value)) secrets.push(value);
        }
      }
    } catch {
      /* tabela pode não existir neste ambiente */
    }
  }
  return secrets;
}

export interface EnsuredWebhookEndpoint {
  endpointId: string;
  livemode: boolean;
  url: string;
  created: boolean;
}

/**
 * Garante endpoint nosso (secret conhecido) para a URL pública no modo
 * ativo. Idempotente: boot repetido reusa o registro, não cria duplicado.
 * Nunca retorna/loga o secret.
 */
export async function ensureStripeWebhookEndpoint(
  url: string,
): Promise<EnsuredWebhookEndpoint> {
  if (!isDatabaseConfigured()) {
    throw new Error("DATABASE_URL ausente: não dá para registrar o endpoint do webhook");
  }
  const pool = getPool();
  await pool.query(TABLE_SQL);

  const stripe = await getUncachableStripeClient();
  // A chave ativa segue o modo do site (teste hoje); livemode deriva dele.
  const activeLivemode = !(await isTestModeActive());

  const existing = await pool.query(
    "SELECT endpoint_id FROM stripe_webhook_endpoints WHERE livemode = $1 AND url = $2 LIMIT 1",
    [activeLivemode, url],
  );
  if (existing.rows[0]?.endpoint_id) {
    // Confirma que o endpoint ainda existe e está ativo na Stripe.
    try {
      const ep = await stripe.webhookEndpoints.retrieve(existing.rows[0].endpoint_id);
      if (ep.status === "enabled" && ep.url === url) {
        return { endpointId: ep.id, livemode: activeLivemode, url, created: false };
      }
      if (ep.status !== "enabled") {
        await stripe.webhookEndpoints.update(ep.id, { disabled: false } as any);
        return { endpointId: ep.id, livemode: activeLivemode, url, created: false };
      }
    } catch (err: any) {
      if (err?.statusCode !== 404 && err?.code !== "resource_missing") throw err;
      await pool.query(
        "DELETE FROM stripe_webhook_endpoints WHERE livemode = $1 AND url = $2",
        [activeLivemode, url],
      );
    }
  }

  const created = await stripe.webhookEndpoints.create({
    url,
    enabled_events: [...STRIPE_WEBHOOK_EVENTS] as any,
    description: "Michels Travel webhook (servidor, secret registrado)",
  });
  if (!isWebhookSecret(created.secret)) {
    throw new Error("Stripe criou o endpoint sem retornar signing secret");
  }
  await pool.query(
    `INSERT INTO stripe_webhook_endpoints (livemode, url, endpoint_id, signing_secret)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (livemode, url) DO UPDATE
       SET endpoint_id = EXCLUDED.endpoint_id, signing_secret = EXCLUDED.signing_secret`,
    [activeLivemode, url, created.id, created.secret],
  );
  console.log(
    `[STRIPE WEBHOOK] Endpoint ${activeLivemode ? "LIVE" : "TESTE"} garantido: ${created.id} -> ${url}`,
  );
  return { endpointId: created.id, livemode: activeLivemode, url, created: true };
}

async function isTestModeActive(): Promise<boolean> {
  try {
    const { db } = await import("../db");
    const { siteSettings } = await import("@shared/schema");
    const [settings] = await db.select().from(siteSettings).limit(1);
    return settings?.testMode ?? true;
  } catch {
    return true;
  }
}
