/**
 * Cloudflare Worker fronting the michelstravel1 container (migration Fase 1).
 *
 * Architecture: Worker -> Durable Object (MichelsTravelContainer) ->
 * Cloudflare Container running the repo's Dockerfile (Express on port 5000).
 * The app itself is untouched; this file is only the Cloudflare layer.
 *
 * Secrets: the 18 Worker secrets (set in Fase 2, never in code) are passed
 * to the container BY NAME ONLY through `envVars` below. No secret value
 * appears in this file, in the repo, or in any commit.
 *
 * Test address only: no custom domain / routes are attached yet (Fase 4).
 * Deploy target for now is the *.workers.dev URL.
 */
import { Container, getContainer } from "@cloudflare/containers";
import { handleBlogFeed } from "./blog-feed";
export { BlogFeed } from "./blog-feed";

export interface Env {
  /** Durable Object binding for the container (one shared instance). */
  MICHELS_TRAVEL_CONTAINER: DurableObjectNamespace<MichelsTravelContainer>;
  /** Alimentador do blog (28/dez/2026): binding so no preview por ora. */
  BLOG_FEED?: DurableObjectNamespace<import("./blog-feed").BlogFeed>;
  // Plain vars from wrangler.jsonc — literal types match what
  // `wrangler types` generates in worker-configuration.d.ts.
  NODE_ENV: "production";
  PORT: "5000";
  APP_URL: string;
  // Worker secrets (Fase 2) — names only; values live in Cloudflare.
  ADMIN_PASSWORD: string;
  AI_INTEGRATIONS_OPENAI_API_KEY: string;
  AI_INTEGRATIONS_OPENAI_BASE_URL: string;
  DATABASE_URL: string;
  DUFFEL_API_TOKEN: string;
  DUFFEL_LIVE_TOKEN: string;
  DUFFEL_WEBHOOK_SECRET: string;
  GEMINI_API_KEY: string;
  GROQ_API_KEY: string;
  GEOAPIFY_API_KEY: string;
  OWNER_PUSH_PRIVATE_KEY: string;
  OWNER_PUSH_PUBLIC_KEY: string;
  OWNER_PUSH_SUBJECT: string;
  PUBLIC_PREFIX: string;
  SECRET_API: string;
  SESSION_SECRET: string;
  STRIPE_LIVE_PUBLISHABLE_KEY: string;
  STRIPE_LIVE_SECRET_KEY: string;
  STRIPE_TEST_PUBLISHABLE_KEY: string;
  STRIPE_TEST_SECRET_KEY: string;
  CONNECTOR_API_KEYS_JSON: string;
  CONNECTOR_MODE: string;
  ADMIN_PASSWORD_HASH: string;
  AI_PROVIDER: string;
  CHATBOT_AGENT_MODEL: string;
  CHATBOT_FALLBACK_MODEL: string;
  CHATBOT_PRIMARY_MODEL: string;
  DEALS_AUTOMATION_ENABLED: string;
  FACEBOOK_PAGE_ACCESS_TOKEN: string;
  FACEBOOK_RECIPIENT_ID: string;
  GEMINI_BASE_URL: string;
  GITHUB_CALLBACK_URL: string;
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  GOOGLE_CALLBACK_URL: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  GROQ_BASE_URL: string;
  GROQ_MODEL: string;
  NUITEE_EUR_USD_RATE: string;
  NUITEE_PRODUCTION_API_KEY: string;
  NUITEE_PRODUCTION_PUBLISHABLE_KEY: string;
  NUITEE_SANDBOX_API_KEY: string;
  NUITEE_SANDBOX_PUBLISHABLE_KEY: string;
  NUITEE_WEBHOOK_SECRET: string;
  NUITEE_WEBHOOK_SIGNING_SECRET: string;
  SELLER_COVERAGE_CONFIRMED_STATES: string;
  SMTP_HOST: string;
  SMTP_PASS: string;
  SMTP_PORT: string;
  SMTP_USER: string;
  STRIPE_WEBHOOK_SECRET: string;
}

export class MichelsTravelContainer extends Container<Env> {
  /** Express listens on 5000 inside the container (Dockerfile EXPOSE 5000). */
  defaultPort = 5000;
  /** Shut the container down after 10 minutes without activity. */
  sleepAfter = "10m";

  /**
   * Environment passed to the container at start. `this.env` is available
   * here: the DurableObject base constructor assigns it before subclass
   * field initializers run. Secrets are referenced by name only.
   * Typed as Record<string, string> so the Durable Object stub stays
   * assignable to the base Container type (see getContainer call below).
   */
  envVars: Record<string, string> = Object.fromEntries(
    Object.entries({
    NODE_ENV: "production",
    PORT: "5000",
    APP_URL: this.env.APP_URL,
    ADMIN_PASSWORD: this.env.ADMIN_PASSWORD,
    AI_INTEGRATIONS_OPENAI_API_KEY: this.env.AI_INTEGRATIONS_OPENAI_API_KEY,
    AI_INTEGRATIONS_OPENAI_BASE_URL: this.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
    DATABASE_URL: this.env.DATABASE_URL,
    DUFFEL_API_TOKEN: this.env.DUFFEL_API_TOKEN,
    DUFFEL_LIVE_TOKEN: this.env.DUFFEL_LIVE_TOKEN,
    DUFFEL_WEBHOOK_SECRET: this.env.DUFFEL_WEBHOOK_SECRET,
    GEMINI_API_KEY: this.env.GEMINI_API_KEY,
    GROQ_API_KEY: this.env.GROQ_API_KEY,
    GEOAPIFY_API_KEY: this.env.GEOAPIFY_API_KEY,
    OWNER_PUSH_PRIVATE_KEY: this.env.OWNER_PUSH_PRIVATE_KEY,
    OWNER_PUSH_PUBLIC_KEY: this.env.OWNER_PUSH_PUBLIC_KEY,
    OWNER_PUSH_SUBJECT: this.env.OWNER_PUSH_SUBJECT,
    PUBLIC_PREFIX: this.env.PUBLIC_PREFIX,
    SECRET_API: this.env.SECRET_API,
    SESSION_SECRET: this.env.SESSION_SECRET,
    STRIPE_LIVE_PUBLISHABLE_KEY: this.env.STRIPE_LIVE_PUBLISHABLE_KEY,
    STRIPE_LIVE_SECRET_KEY: this.env.STRIPE_LIVE_SECRET_KEY,
    STRIPE_TEST_PUBLISHABLE_KEY: this.env.STRIPE_TEST_PUBLISHABLE_KEY,
    STRIPE_TEST_SECRET_KEY: this.env.STRIPE_TEST_SECRET_KEY,
    CONNECTOR_API_KEYS_JSON: this.env.CONNECTOR_API_KEYS_JSON,
    CONNECTOR_MODE: this.env.CONNECTOR_MODE,
    ADMIN_PASSWORD_HASH: this.env.ADMIN_PASSWORD_HASH,
    AI_PROVIDER: this.env.AI_PROVIDER,
    CHATBOT_AGENT_MODEL: this.env.CHATBOT_AGENT_MODEL,
    CHATBOT_FALLBACK_MODEL: this.env.CHATBOT_FALLBACK_MODEL,
    CHATBOT_PRIMARY_MODEL: this.env.CHATBOT_PRIMARY_MODEL,
    DEALS_AUTOMATION_ENABLED: this.env.DEALS_AUTOMATION_ENABLED,
    FACEBOOK_PAGE_ACCESS_TOKEN: this.env.FACEBOOK_PAGE_ACCESS_TOKEN,
    FACEBOOK_RECIPIENT_ID: this.env.FACEBOOK_RECIPIENT_ID,
    GEMINI_BASE_URL: this.env.GEMINI_BASE_URL,
    GITHUB_CALLBACK_URL: this.env.GITHUB_CALLBACK_URL,
    GITHUB_CLIENT_ID: this.env.GITHUB_CLIENT_ID,
    GITHUB_CLIENT_SECRET: this.env.GITHUB_CLIENT_SECRET,
    GOOGLE_CALLBACK_URL: this.env.GOOGLE_CALLBACK_URL,
    GOOGLE_CLIENT_ID: this.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: this.env.GOOGLE_CLIENT_SECRET,
    GROQ_BASE_URL: this.env.GROQ_BASE_URL,
    GROQ_MODEL: this.env.GROQ_MODEL,
    NUITEE_EUR_USD_RATE: this.env.NUITEE_EUR_USD_RATE,
    NUITEE_PRODUCTION_API_KEY: this.env.NUITEE_PRODUCTION_API_KEY,
    NUITEE_PRODUCTION_PUBLISHABLE_KEY: this.env.NUITEE_PRODUCTION_PUBLISHABLE_KEY,
    NUITEE_SANDBOX_API_KEY: this.env.NUITEE_SANDBOX_API_KEY,
    NUITEE_SANDBOX_PUBLISHABLE_KEY: this.env.NUITEE_SANDBOX_PUBLISHABLE_KEY,
    NUITEE_WEBHOOK_SECRET: this.env.NUITEE_WEBHOOK_SECRET,
    NUITEE_WEBHOOK_SIGNING_SECRET: this.env.NUITEE_WEBHOOK_SIGNING_SECRET,
    SELLER_COVERAGE_CONFIRMED_STATES: this.env.SELLER_COVERAGE_CONFIRMED_STATES,
    SMTP_HOST: this.env.SMTP_HOST,
    SMTP_PASS: this.env.SMTP_PASS,
    SMTP_PORT: this.env.SMTP_PORT,
    SMTP_USER: this.env.SMTP_USER,
    STRIPE_WEBHOOK_SECRET: this.env.STRIPE_WEBHOOK_SECRET,
    // Preview versions do not inherit production secrets: omit missing
    // values instead of passing the literal string "undefined" to the
    // container (which made DATABASE_URL="undefined" and every DB query
    // fail as a misleading "Failed query" 500).
    }).filter(([, v]) => typeof v === "string" && v !== "" && v !== "undefined" && v !== "null"),
  );
}

export class MichelsTravelContainerV2 extends MichelsTravelContainer {}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Alimentador do blog: /api/blog-feed* responde no Worker/DO,
    // sem acordar o container; todo o resto segue igual (tradicao).
    const feed = await handleBlogFeed(request, env);
    if (feed) return feed;
    // One shared container instance serves the whole app (single Express
    // server, in-memory notification loop). `stub.fetch` forwards the
    // request as-is, including WebSocket upgrades (voice assistant).
    const container = getContainer(env.MICHELS_TRAVEL_CONTAINER);
    return container.fetch(request);
  },
};
