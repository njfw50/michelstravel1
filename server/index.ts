import express, { type Request, type Response, type NextFunction } from "express";
import { runMigrations } from 'stripe-replit-sync';
import { registerRoutes } from "./routes";
import { registerVoiceEscalationRoutes } from "./routes/voice_escalation";
import { registerSeniorCareRoutes } from "./routes/senior_care";
import { registerConnectorRoutes } from "./services/connector";
import { registerApiFallback } from "./apiFallback";
import { serveStatic } from "./static";
import { getStripeSync } from "./stripeClient";
import { WebhookHandlers } from "./webhookHandlers";
import { DuffelWebhookHandlers } from "./duffelWebhookHandlers";
import { createServer } from "http";
import { setupAuth, registerAuthRoutes } from "./replit_integrations/auth";
import { runAppMigrations } from "./appMigrations";
import { ensureDefaultBlogPosts } from "./blogSeed";
import { startItineraryNotificationLoop } from "./services/itineraryNotification";

const app = express();
const httpServer = createServer(app);

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

export interface StripeLiveAccountDiag {
  accountId: string | null;
  livemode: boolean | null;
  businessName: string | null;
  country: string | null;
  email: string | null;
  supportEmail: string | null;
  businessProfileName: string | null;
  dashboardDisplayName: string | null;
  errorMessage: string | null;
  errorCode: string | null;
}

export interface StripeInitDiag {
  ok: boolean;
  webhookUrl: string | null;
  errorMessage: string | null;
  errorCode: string | null;
  ranAt: string;
  liveAccount?: StripeLiveAccountDiag;
}

let liveAccountDiag: StripeLiveAccountDiag | undefined;

const setStripeInitDiag = (diag: StripeInitDiag): void => {
  (globalThis as { __stripeInitDiag?: StripeInitDiag }).__stripeInitDiag = {
    ...diag,
    liveAccount: liveAccountDiag,
  };
};

// Identify which Stripe account STRIPE_LIVE_SECRET_KEY belongs to.
// Records identity only — never the key or any fragment of it.
async function identifyLiveAccount(): Promise<void> {
  const liveKey = process.env.STRIPE_LIVE_SECRET_KEY?.trim();
  if (!liveKey) {
    liveAccountDiag = {
      accountId: null,
      livemode: null,
      businessName: null,
      country: null,
      email: null,
      supportEmail: null,
      businessProfileName: null,
      dashboardDisplayName: null,
      errorMessage: 'STRIPE_LIVE_SECRET_KEY is not set',
      errorCode: 'MISSING_LIVE_KEY',
    };
    return;
  }
  try {
    const res = await fetch('https://api.stripe.com/v1/account', {
      headers: { Authorization: `Bearer ${liveKey}` },
    });
    const body: any = await res.json().catch(() => null);
    if (!res.ok || !body?.id) {
      liveAccountDiag = {
        accountId: null,
        livemode: null,
        businessName: null,
        country: null,
        email: null,
        supportEmail: null,
        businessProfileName: null,
        dashboardDisplayName: null,
        errorMessage: typeof body?.error?.message === 'string' ? body.error.message.slice(0, 500) : `Stripe account lookup failed with HTTP ${res.status}`,
        errorCode: typeof body?.error?.code === 'string' ? body.error.code : `HTTP_${res.status}`,
      };
      return;
    }
    liveAccountDiag = {
      accountId: body.id,
      livemode: liveKey.startsWith('sk_live_') || liveKey.startsWith('rk_live_'),
      businessName: body.business_profile?.name ?? body.settings?.dashboard?.display_name ?? null,
      country: body.country ?? null,
      email: typeof body.email === 'string' ? body.email : null,
      supportEmail: typeof body.business_profile?.support_email === 'string' ? body.business_profile.support_email : null,
      businessProfileName: typeof body.business_profile?.name === 'string' ? body.business_profile.name : null,
      dashboardDisplayName: typeof body.settings?.dashboard?.display_name === 'string' ? body.settings.dashboard.display_name : null,
      errorMessage: null,
      errorCode: null,
    };
  } catch (error: any) {
    liveAccountDiag = {
      accountId: null,
      livemode: null,
      businessName: null,
      country: null,
      email: null,
      supportEmail: null,
      businessProfileName: null,
      dashboardDisplayName: null,
      errorMessage: typeof error?.message === 'string' ? error.message.slice(0, 500) : String(error).slice(0, 500),
      errorCode: typeof error?.code === 'string' ? error.code : null,
    };
  }
}

// Initialize Stripe schema and sync data on startup
async function initStripe() {
  await identifyLiveAccount();
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    console.warn('DATABASE_URL environment variable is not set. Stripe integration skipped.');
    setStripeInitDiag({
      ok: false,
      webhookUrl: null,
      errorMessage: 'DATABASE_URL environment variable is not set',
      errorCode: 'MISSING_DATABASE_URL',
      ranAt: new Date().toISOString(),
    });
    return;
  }

  try {
    console.log('Initializing Stripe schema...');
    await runMigrations({ 
      databaseUrl
    });
    console.log('Stripe schema ready');

    // Get StripeSync instance
    const stripeSync = await getStripeSync();

    // Set up managed webhook
    console.log('Setting up managed webhook...');
    const rawAppUrl = process.env.APP_URL?.trim();
    const isGarbageAppUrl = !rawAppUrl || /^(undefined|null)$/i.test(rawAppUrl);
    const normalizedAppUrl = isGarbageAppUrl
      ? (rawAppUrl ? "https://michelstravel.com" : `http://127.0.0.1:${process.env.PORT || "5000"}`)
      : (/^https?:\/\//i.test(rawAppUrl) ? rawAppUrl : `https://${rawAppUrl}`);
    const webhookBaseUrl = normalizedAppUrl.replace(/\/$/, "");
    const targetWebhookUrl = `${webhookBaseUrl}/api/stripe/webhook`;
    const webhookResult = await stripeSync.findOrCreateManagedWebhook(targetWebhookUrl);

    // Endpoint NOSSO com secret conhecido (modo ativo): o gerenciado do
    // sync pode ser de outro modo/conta e o manual do Dashboard tem
    // secret que o servidor nunca conheceu — foi isso que deixou o
    // webhook de teste sem cumprir. Idempotente, secret nunca logado.
    try {
      const { ensureStripeWebhookEndpoint } = await import("./services/stripeWebhook");
      const ensured = await ensureStripeWebhookEndpoint(targetWebhookUrl);
      console.log(`[STRIPE WEBHOOK] Endpoint ${ensured.livemode ? "LIVE" : "TESTE"} ${ensured.created ? "criado" : "reusado"}: ${ensured.endpointId}`);
    } catch (ensureErr: any) {
      console.error('[STRIPE WEBHOOK] Falha garantindo endpoint próprio:', ensureErr?.message);
    }
    
    if (webhookResult && typeof webhookResult.url === 'string') {
        console.log(`Webhook configured: ${webhookResult.url}`);
        setStripeInitDiag({
          ok: true,
          webhookUrl: webhookResult.url,
          errorMessage: null,
          errorCode: null,
          ranAt: new Date().toISOString(),
        });
    } else {
        console.warn('Webhook configuration returned no webhook object. This might be expected in some dev environments or if already configured.');
        setStripeInitDiag({
          ok: false,
          webhookUrl: targetWebhookUrl,
          errorMessage: 'findOrCreateManagedWebhook returned no webhook object',
          errorCode: 'NO_WEBHOOK_RETURNED',
          ranAt: new Date().toISOString(),
        });
    }

    // Sync all existing Stripe data
    console.log('Syncing Stripe data...');
    // Start syncing backfill in the background so server can start immediately
    stripeSync.syncBackfill()
      .then(() => {
        console.log('Stripe data synced');
      })
      .catch((err: any) => {
        console.error('Error syncing Stripe data:', err);
      });
  } catch (error: any) {
    console.error('Failed to initialize Stripe:', error);
    setStripeInitDiag({
      ok: false,
      webhookUrl: null,
      errorMessage: typeof error?.message === 'string' ? error.message.slice(0, 500) : String(error).slice(0, 500),
      errorCode: typeof error?.code === 'string' ? error.code : (typeof error?.type === 'string' ? error.type : null),
      ranAt: new Date().toISOString(),
    });
    // Don't throw error to allow app to start without Stripe if misconfigured
  }
}

// Register Stripe webhook route BEFORE express.json()
// This is critical - webhook needs raw Buffer, not parsed JSON
app.post(
  '/api/stripe/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    const signature = req.headers['stripe-signature'];

    if (!signature) {
      return res.status(400).json({ error: 'Missing stripe-signature' });
    }

    try {
      const sig = Array.isArray(signature) ? signature[0] : signature;

      // Validate that req.body is a Buffer (not parsed JSON)
      if (!Buffer.isBuffer(req.body)) {
        const errorMsg = 'STRIPE WEBHOOK ERROR: req.body is not a Buffer. ' +
          'This means express.json() ran before this webhook route. ' +
          'FIX: Move this webhook route registration BEFORE app.use(express.json()) in your code.';
        console.error(errorMsg);
        return res.status(500).json({ error: 'Webhook processing error' });
      }

      await WebhookHandlers.processWebhook(req.body as Buffer, sig);

      res.status(200).json({ received: true });
    } catch (error: any) {
      console.error('Webhook error:', error.message);

      // Log helpful error message if it's the common "payload must be Buffer" error
      if (error.message && error.message.includes('payload must be provided as a string or a Buffer')) {
        const helpfulMsg = 'STRIPE WEBHOOK ERROR: Payload is not a Buffer. ' +
          'This usually means express.json() parsed the body before the webhook handler. ' +
          'FIX: Ensure the webhook route is registered BEFORE app.use(express.json()).';
        console.error(helpfulMsg);
      }

      res.status(400).json({ error: 'Webhook processing error' });
    }
  }
);

app.post(
  '/api/duffel/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    const signatureHeader = req.headers['x-duffel-signature'];

    if (!signatureHeader) {
      return res.status(400).json({ error: 'Missing X-Duffel-Signature header' });
    }

    if (!Buffer.isBuffer(req.body)) {
      console.error('[DUFFEL WEBHOOK] req.body is not a Buffer');
      return res.status(500).json({ error: 'Webhook processing error' });
    }

    try {
      const sig = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;
      const result = await DuffelWebhookHandlers.processWebhook(req.body as Buffer, sig);

      if (result.success) {
        res.status(200).json({ received: true });
      } else {
        res.status(400).json({ error: result.message });
      }
    } catch (error: any) {
      console.error('[DUFFEL WEBHOOK] Error:', error.message);
      res.status(400).json({ error: 'Webhook processing error' });
    }
  }
);

// Webhook Nuitee (presidente 21/dez/2026 21:48): raw body p/ assinatura
// SHA-512 oficial; token do dashboard no header authorization. Fail-closed
// sem NUITEE_WEBHOOK_SECRET / NUITEE_WEBHOOK_SIGNING_SECRET no cofre.
// Endpoint p/ cadastrar: POST /api/webhooks/nuitee (Developer tools → Webhooks).
app.post(
  '/api/webhooks/nuitee',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body)) return res.status(500).json({ error: 'Webhook processing error' });
    try {
      const { processNuiteeWebhook } = await import('./nuiteeWebhookHandlers');
      const out = await processNuiteeWebhook(req.body as Buffer, req.headers as Record<string, string | string[] | undefined>);
      return res.status(out.http).json(out.body);
    } catch (error: any) {
      console.error('[NUITEE WEBHOOK] Error:', error.message);
      return res.status(400).json({ error: 'Webhook processing error' });
    }
  }
);

app.use(express.json({ limit: "8mb" }));
app.use(express.urlencoded({ extended: false, limit: "8mb" }));

app.use((req, res, next) => {
  if (req.path.startsWith("/api")) {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
  }

  if (req.path === "/sw.js" || req.path === "/manifest.json") {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
  }

  next();
});

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  // Critical startup services
  try {
    await runAppMigrations();
  } catch (err) {
    console.error("Critical error during migrations:", err);
    // Continue anyway to allow health checks to pass if DB is just slow
  }

  // Non-critical background tasks
  ensureDefaultBlogPosts().catch(err => console.error("Blog seed failed:", err));
  initStripe().catch(err => console.error("Stripe init failed:", err));

  // Auth and Routes
  try {
    await setupAuth(app);
    registerAuthRoutes(app);
    registerRoutes(app);
    registerVoiceEscalationRoutes(app);
    registerSeniorCareRoutes(app);
    registerConnectorRoutes(app);
    registerApiFallback(app);
  } catch (err) {
    console.error("Route registration failed:", err);
  }

  // Background loops
  try {
    startItineraryNotificationLoop();
  } catch (err) {
    console.error("Background loops failed to start:", err);
  }

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  if (app.get("env") === "development") {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  } else {
    serveStatic(app);
  }

  const port = parseInt(process.env.PORT || "5000", 10);
  const listenOptions = {
    port,
    host: "0.0.0.0",
    ...(process.platform === "win32" ? {} : { reusePort: true }),
  };

  httpServer.listen(
    listenOptions,
    () => {
      log(`serving on port ${port}`);
    },
  );
})().catch((error) => {
  console.error("Server bootstrap failed:", error);
  process.exit(1);
});
