import OpenAI from "openai";

/**
 * Cadeia de motores da MIA (ordem do presidente, 2026-12-12):
 *   1. Gemini (primário, chave grátis do presidente)
 *   2. Groq com Q (reserva grátis, sem cartão; prompt curto por causa
 *      dos limites do plano free — 6k tokens/min no llama-3.1-8b-instant)
 *   3. Fallback local seguro (chatbotFallback, fora daqui)
 * Grok com K (xAI) NÃO entra: API paga, sem plano grátis real.
 * Cerebras saiu da cadeia: é trial de US$5/30 dias com cartão, não grátis.
 * Chaves só em secret do servidor (GEMINI_API_KEY / GROQ_API_KEY),
 * nunca no browser, nunca em chat/log.
 */

export type ChatbotAiProvider = "gemini" | "groq" | "none";

export interface ChatbotAiChainEntry {
  provider: Exclude<ChatbotAiProvider, "none">;
  model: string;
  configured: boolean;
}

export interface ChatbotAiStatus {
  provider: ChatbotAiProvider;
  available: boolean;
  agentMode: "ai" | "basic";
  label: string;
  primaryModel: string | null;
  fallbackModel: string | null;
  agentModel: string | null;
  /** Cadeia completa na ordem de tentativa (sem nenhum valor de chave). */
  chain: ChatbotAiChainEntry[];
  groqConfigured: boolean;
  reserveProvider: ChatbotAiProvider;
}

export interface ChatbotAiClientConfig extends ChatbotAiStatus {
  client: OpenAI | null;
  baseURL: string | null;
}

const DEFAULT_GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
const DEFAULT_GROQ_BASE_URL = "https://api.groq.com/openai/v1";
/** Modelo reserva: o de maior cota free do Groq (14.4k req/dia, 500k tok/dia). */
export const DEFAULT_GROQ_MODEL = "llama-3.1-8b-instant";
/** Teto de saída na reserva: protege a cota diária de tokens. */
export const GROQ_MAX_OUTPUT_TOKENS = 300;

interface ProviderConfig {
  provider: Exclude<ChatbotAiProvider, "none">;
  label: string;
  apiKey: string;
  baseURL: string;
  primaryModel: string;
  fallbackModel: string;
  agentModel: string;
  client: OpenAI;
}

let cachedChain: ProviderConfig[] | null = null;

function buildChain(): ProviderConfig[] {
  if (cachedChain) return cachedChain;

  const requested = (process.env.AI_PROVIDER || "auto").trim().toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || null;
  const groqKey = process.env.GROQ_API_KEY?.trim() || null;
  const chain: ProviderConfig[] = [];

  const make = (cfg: Omit<ProviderConfig, "client">): ProviderConfig => ({
    ...cfg,
    // maxRetries 0: erro/cota do primário cai NA HORA pra reserva,
    // sem o SDK repetir a chamada e atrasar a resposta ao cliente.
    client: new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL, maxRetries: 0, timeout: 20_000 }),
  });

  if (geminiKey && requested !== "groq") {
    const model = process.env.CHATBOT_PRIMARY_MODEL?.trim() || "gemini-3.5-flash-lite";
    chain.push(make({
      provider: "gemini",
      label: "Gemini",
      apiKey: geminiKey,
      baseURL: process.env.GEMINI_BASE_URL?.trim() || DEFAULT_GEMINI_BASE_URL,
      primaryModel: model,
      fallbackModel: process.env.CHATBOT_FALLBACK_MODEL?.trim() || model,
      agentModel: process.env.CHATBOT_AGENT_MODEL?.trim() || model,
    }));
  }

  if (groqKey && requested !== "gemini") {
    const model = process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
    chain.push(make({
      provider: "groq",
      label: "Groq",
      apiKey: groqKey,
      baseURL: process.env.GROQ_BASE_URL?.trim() || DEFAULT_GROQ_BASE_URL,
      primaryModel: model,
      fallbackModel: model,
      agentModel: model,
    }));
  }

  cachedChain = chain;
  return chain;
}

/** Só para testes: limpa o cache de provedores entre cenários. */
export function resetChatbotAiChainForTests(): void {
  cachedChain = null;
}

export function getChatbotAiChain(): ProviderConfig[] {
  return buildChain();
}

function chainStatus(): ChatbotAiChainEntry[] {
  const chain = buildChain();
  const entries: ChatbotAiChainEntry[] = chain.map((c) => ({
    provider: c.provider,
    model: c.primaryModel,
    configured: true,
  }));
  // Reserva ainda sem chave aparece como não configurada: o painel/status
  // mostra exatamente o que falta (presidente colar GROQ_API_KEY).
  if (!chain.some((c) => c.provider === "groq")) {
    entries.push({ provider: "groq", model: process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL, configured: false });
  }
  return entries;
}

export function getChatbotAiClient(): ChatbotAiClientConfig {
  const chain = buildChain();
  const first = chain[0];
  const status: ChatbotAiStatus = {
    provider: first?.provider ?? "none",
    available: Boolean(first),
    agentMode: first ? "ai" : "basic",
    label: first?.label ?? "Basic",
    primaryModel: first?.primaryModel ?? null,
    fallbackModel: first?.fallbackModel ?? null,
    agentModel: first?.agentModel ?? null,
    chain: chainStatus(),
    groqConfigured: chain.some((c) => c.provider === "groq"),
    reserveProvider: chain[1]?.provider ?? "none",
  };
  return { ...status, client: first?.client ?? null, baseURL: first?.baseURL ?? null };
}

export function getChatbotAiStatus(): ChatbotAiStatus {
  const { client: _client, baseURL: _baseURL, ...status } = getChatbotAiClient();
  return status;
}

/**
 * Prompt curto da reserva Groq. O plano free limita tokens/minuto
 * (6k no 8b-instant): persona + base de 64 entradas estouraria a cota
 * numa chamada só. Na reserva vai só o essencial duro + últimas
 * mensagens truncadas. Preço datado do Banco Vivo já é respondido
 * antes, na camada determinística — a reserva não precisa da base.
 */
export const GROQ_COMPACT_SYSTEM = `You are MIA / Michel de Souza, general manager of Michel's Travel, a travel agency in Newark, NJ. Answer fluidly in the client's language (PT/EN/ES), short and direct, remembering the conversation. Never repeat a full greeting after the first message.
Hard rules: never invent price, fare, availability or schedule; USD only, never R$/reais, never a price range or typical/average estimate, no number from memory — without a dated agency reference or live result, give no number and say the price is verified live before quoting. Never discount, close a sale, reserve, charge or issue; you orient and prepare. Agency fee: international flight without commission US$75/passenger; domestic US$40/passenger (max 4 per reservation); net products 10-15% margin; commission-paying cruises/packages no extra fee. Quote tiers: Opção 1 — Econômica, Opção 2 — Custo-benefício, Opção 3 — Conforto. Cruise package always: flight 2 days before embarkation, hotel 2 nights before + 1 after, return next day.
Documents: only official travel documents accepted at airports (passport international; official US ID domestic US; RG/CIN or CPF Brazil domestic as accepted by the airline).
Links: only internal Michel's Travel pages — flight /search, cruise /cruzeiros, Universal /universal, package /pacotes, hotel /hoteis. Never external links, never name suppliers. Do not push WhatsApp; only if the client asks for a human: "Fale conosco" WhatsApp (862) 350-1161. Never ask for card, CVV, password or document photo. Never call the client "presidente".`;

export function compactMessagesForGroq(
  messages: Array<{ role: string; content: unknown }>,
): Array<{ role: "system" | "user" | "assistant"; content: string }> {
  const turns = messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .slice(-6)
    .map((m) => ({
      role: m.role as "user" | "assistant",
      content: String(m.content || "").slice(0, 600),
    }));
  return [{ role: "system", content: GROQ_COMPACT_SYSTEM }, ...turns];
}

interface ChainAttempt {
  config: ProviderConfig;
  model: string;
  options: Record<string, unknown>;
}

/**
 * Monta as tentativas na ordem da cadeia. O primário usa o modelo
 * pedido (e seu fallback de mesmo provedor); a reserva Groq usa o
 * modelo dela, prompt curto, sem tools e com teto de saída menor.
 */
function buildAttempts(options: Record<string, unknown>): ChainAttempt[] {
  const { model, fallbackModel, messages, ...rest } = options as {
    model?: string | null;
    fallbackModel?: string | null;
    messages?: Array<{ role: string; content: unknown }>;
  } & Record<string, unknown>;
  const attempts: ChainAttempt[] = [];

  for (const config of buildChain()) {
    if (config.provider === "groq") {
      const { tools: _tools, tool_choice: _tc, response_format, ...groqRest } = rest as Record<string, unknown>;
      attempts.push({
        config,
        model: config.primaryModel,
        options: {
          ...groqRest,
          ...(response_format ? { response_format } : {}),
          messages: compactMessagesForGroq(messages || []),
          max_tokens: Math.min(Number(rest.max_tokens) || GROQ_MAX_OUTPUT_TOKENS, GROQ_MAX_OUTPUT_TOKENS),
        },
      });
    } else {
      const candidates = [model || config.primaryModel, fallbackModel || config.fallbackModel]
        .filter((c, i, all): c is string => Boolean(c) && all.indexOf(c) === i);
      for (const candidate of candidates) {
        attempts.push({ config, model: candidate, options: { ...rest, messages } });
      }
    }
  }
  return attempts;
}

/** Completion seguindo a cadeia Gemini → Groq; lança só se todos falharem. */
export async function createChatCompletionWithChain(options: Record<string, unknown>): Promise<any> {
  const attempts = buildAttempts(options);
  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      return await attempt.config.client.chat.completions.create({
        ...attempt.options,
        model: attempt.model,
      } as any);
    } catch (error) {
      lastError = error;
      console.error(`MIA LLM ${attempt.config.provider}/${attempt.model} falhou, tentando próximo da cadeia:`,
        error instanceof Error ? error.message : String(error));
    }
  }
  throw lastError || new Error("No chatbot model configured");
}

/** Streaming seguindo a cadeia; falha na abertura cai pra reserva. */
export async function createStreamingChatCompletionWithChain(options: Record<string, unknown>): Promise<any> {
  const attempts = buildAttempts(options);
  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      return await attempt.config.client.chat.completions.create({
        ...attempt.options,
        model: attempt.model,
        stream: true,
      } as any);
    } catch (error) {
      lastError = error;
      console.error(`MIA LLM stream ${attempt.config.provider}/${attempt.model} falhou, tentando próximo da cadeia:`,
        error instanceof Error ? error.message : String(error));
    }
  }
  throw lastError || new Error("No chatbot model configured");
}
