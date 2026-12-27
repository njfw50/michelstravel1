#!/usr/bin/env node
// Inventário de NOMES de variáveis de ambiente por deployment
// (item 7 do lote Código Canônico, presidente 22/dez/2026).
//
// Uso:  node script/check-env-names.mjs [--profile preview|production|sandbox] [--json]
//
// Lista presença/ausência de cada nome conhecido e, com --profile,
// reprova (exit 1) se faltar obrigatória do perfil ou se houver nome
// proibido presente (ex.: chave sandbox Nuitee em produção, chave live
// no preview). NUNCA imprime valor — só nome + PRESENTE/AUSENTE.
// Tabela completa e passo a passo: docs/secrets-por-deployment.md.

export const ENV_GROUPS = {
  core: [
    "NODE_ENV", "PORT", "APP_URL", "DATABASE_URL", "SESSION_SECRET",
    "ADMIN_PASSWORD_HASH", "ADMIN_PASSWORD", // legado: apagar após o hash
  ],
  nuitee: [
    "NUITEE_SANDBOX_API_KEY", "NUITEE_SANDBOX_PUBLISHABLE_KEY",
    "NUITEE_PRODUCTION_API_KEY", "NUITEE_PRODUCTION_PUBLISHABLE_KEY",
    "NUITEE_EUR_USD_RATE", "NUITEE_WEBHOOK_SECRET", "NUITEE_WEBHOOK_SIGNING_SECRET",
  ],
  stripe: [
    "STRIPE_TEST_SECRET_KEY", "STRIPE_TEST_PUBLISHABLE_KEY", "STRIPE_TEST_WEBHOOK_SECRET",
    "STRIPE_LIVE_SECRET_KEY", "STRIPE_LIVE_PUBLISHABLE_KEY", "STRIPE_LIVE_WEBHOOK_SECRET",
    "STRIPE_WEBHOOK_SECRET", // legado (fallback de verificação)
  ],
  duffel: ["DUFFEL_API_TOKEN", "DUFFEL_LIVE_TOKEN", "DUFFEL_WEBHOOK_SECRET"],
  email: ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"],
  github_oauth: ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "GITHUB_CALLBACK_URL"],
  // Login Google (fail-closed sem os três; callback por deployment no wrangler).
  google_oauth: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_CALLBACK_URL"],
  ia: [
    "AI_PROVIDER", "GEMINI_API_KEY", "GEMINI_BASE_URL", "GROQ_API_KEY",
    "GROQ_BASE_URL", "GROQ_MODEL", "CHATBOT_PRIMARY_MODEL",
    "CHATBOT_FALLBACK_MODEL", "CHATBOT_AGENT_MODEL",
    "AI_INTEGRATIONS_OPENAI_API_KEY", "AI_INTEGRATIONS_OPENAI_BASE_URL",
  ],
  integracoes: [
    "FACEBOOK_PAGE_ACCESS_TOKEN", "FACEBOOK_RECIPIENT_ID",
    "GEOAPIFY_API_KEY", "VITE_GEOAPIFY_API_KEY",
    "CONNECTOR_API_KEYS_JSON", "CONNECTOR_MODE",
  ],
  plataforma_legado: [
    "REPLIT_DEPLOYMENT", "REPLIT_CONNECTORS_HOSTNAME", "REPL_IDENTITY",
    "WEB_REPL_RENEWAL", "NODE_TLS_REJECT_UNAUTHORIZED", "VOICE_PORT", "SMOKE_URL",
  ],
};

export const ENV_NAMES = Object.values(ENV_GROUPS).flat();

const CORE_REQUIRED = ["NODE_ENV", "APP_URL", "DATABASE_URL", "SESSION_SECRET", "ADMIN_PASSWORD_HASH"];

// Perfis: obrigatórias p/ o deployment funcionar no modo dele e
// proibidas (presença = risco de cobrar real no lugar errado ou de
// "resolver" colando sandbox em produção — nunca).
export const PROFILES = {
  // Preview redesign-2027: só teste/sandbox, cobrança real desligada.
  preview: {
    required: [
      ...CORE_REQUIRED,
      "NUITEE_SANDBOX_API_KEY", "NUITEE_SANDBOX_PUBLISHABLE_KEY", "NUITEE_EUR_USD_RATE",
      "STRIPE_TEST_SECRET_KEY", "STRIPE_TEST_PUBLISHABLE_KEY", "STRIPE_TEST_WEBHOOK_SECRET",
    ],
    forbidden: [
      "NUITEE_PRODUCTION_API_KEY", "NUITEE_PRODUCTION_PUBLISHABLE_KEY",
      "STRIPE_LIVE_SECRET_KEY", "DUFFEL_LIVE_TOKEN",
    ],
  },
  // Sandbox/local: igual ao preview, sem exigir APP_URL pública.
  sandbox: {
    required: [
      "DATABASE_URL", "SESSION_SECRET",
      "NUITEE_SANDBOX_API_KEY", "NUITEE_SANDBOX_PUBLISHABLE_KEY", "NUITEE_EUR_USD_RATE",
      "STRIPE_TEST_SECRET_KEY", "STRIPE_TEST_PUBLISHABLE_KEY",
    ],
    forbidden: [
      "NUITEE_PRODUCTION_API_KEY", "NUITEE_PRODUCTION_PUBLISHABLE_KEY",
      "STRIPE_LIVE_SECRET_KEY", "DUFFEL_LIVE_TOKEN",
    ],
  },
  // Produção NA VIRADA para cobrança real (hoje ela roda em modo teste
  // por ordem do presidente; live só entra com ordem expressa dele).
  production: {
    required: [
      ...CORE_REQUIRED,
      "NUITEE_PRODUCTION_API_KEY", "NUITEE_PRODUCTION_PUBLISHABLE_KEY", "NUITEE_EUR_USD_RATE",
      "NUITEE_WEBHOOK_SECRET",
      "STRIPE_LIVE_SECRET_KEY", "STRIPE_LIVE_PUBLISHABLE_KEY", "STRIPE_LIVE_WEBHOOK_SECRET",
    ],
    forbidden: ["NUITEE_SANDBOX_API_KEY", "NUITEE_SANDBOX_PUBLISHABLE_KEY", "ADMIN_PASSWORD"],
  },
};

/** Presença por nome — booleanos apenas, valor nunca sai daqui. */
export function checkEnvNames(env = process.env) {
  return ENV_NAMES.map((name) => {
    const v = env[name];
    return { name, present: Boolean(v && v !== "undefined" && v !== "null") };
  });
}

export function evaluateProfile(profileName, env = process.env) {
  const profile = PROFILES[profileName];
  if (!profile) throw new Error(`perfil desconhecido: ${profileName} (use preview|production|sandbox)`);
  const present = new Set(checkEnvNames(env).filter((r) => r.present).map((r) => r.name));
  const missingRequired = profile.required.filter((n) => !present.has(n));
  const forbiddenPresent = profile.forbidden.filter((n) => present.has(n));
  return { profile: profileName, ok: missingRequired.length === 0 && forbiddenPresent.length === 0, missingRequired, forbiddenPresent };
}

function main(argv) {
  const profileIdx = argv.indexOf("--profile");
  const profileName = profileIdx >= 0 ? argv[profileIdx + 1] : null;
  const asJson = argv.includes("--json");
  const results = checkEnvNames();
  const evaluation = profileName ? evaluateProfile(profileName) : null;
  if (asJson) {
    console.log(JSON.stringify({ names: results, evaluation }, null, 2));
  } else {
    for (const [group, names] of Object.entries(ENV_GROUPS)) {
      console.log(`\n[${group}]`);
      for (const name of names) {
        const present = results.find((r) => r.name === name)?.present;
        console.log(`  ${present ? "PRESENTE" : "AUSENTE "}  ${name}`);
      }
    }
    const presentCount = results.filter((r) => r.present).length;
    console.log(`\n${presentCount}/${results.length} nomes presentes (valores nunca exibidos).`);
    if (evaluation) {
      if (evaluation.missingRequired.length) console.log(`FALTAM obrigatórias (${evaluation.profile}): ${evaluation.missingRequired.join(", ")}`);
      if (evaluation.forbiddenPresent.length) console.log(`PROIBIDAS presentes (${evaluation.profile}): ${evaluation.forbiddenPresent.join(", ")}`);
      console.log(evaluation.ok ? `Perfil ${evaluation.profile}: OK` : `Perfil ${evaluation.profile}: REPROVADO`);
    }
  }
  if (evaluation && !evaluation.ok) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main(process.argv.slice(2));
