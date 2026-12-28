import { conversations } from "@shared/schema";
import { nanoid } from "nanoid";

import { db } from "../db";
import { createChatCompletionWithChain, createStreamingChatCompletionWithChain, getChatbotAiClient, getChatbotAiStatus, type ChatbotAiClientConfig, type ChatbotAiStatus } from "./chatbotAi";
import { buildBasicChatResponse, normalizeChatLanguage, type SupportedChatLanguage } from "./chatbotFallback";
import { buildMichelSystemPrompt } from "./michelPersona";
import { deriveTripState, dialogueReply, stateContextForPrompt } from "./conversationState";
import { miaDetectLang } from "./miaSemantic";
import { MIA_GUARDRAILS, miaGuardInventedPriceOutput, miaTrimHistory, stripExternalSalesLinks } from "./miaEngine";

export interface ServiceAiRequestContext {
  pathname?: string | null;
  search?: string | null;
  serviceMode?: string | null;
}

export interface ServiceAiSessionInput {
  visitorId?: string | null;
  language?: string | null;
}

export interface ServiceAiStatus extends ChatbotAiStatus {
  service: "michel-gerente-ia";
  channel: "sales-support";
  capabilities: string[];
}

const serviceAiClient = getChatbotAiClient();

const SERVICE_AI_CAPABILITIES = [
  "sales-guidance",
  "flight-search",
  "booking-lookup",
  "booking-prefill",
  "human-escalation",
];

const SUPPORT_SYSTEM_PROMPT = buildMichelSystemPrompt("support");

const AGENT_SYSTEM_PROMPT = buildMichelSystemPrompt("agent");

export const SERVICE_AI_AGENT_TOOLS: any[] = [
  {
    type: "function",
    function: {
      name: "search_flights",
      description: "Search flights when the customer provides origin, destination, and departure date.",
      parameters: {
        type: "object",
        properties: {
          origin: { type: "string" },
          destination: { type: "string" },
          date: { type: "string" },
          returnDate: { type: "string" },
          adults: { type: "string" },
          cabinClass: { type: "string", enum: ["economy", "premium_economy", "business", "first"] },
        },
        required: ["origin", "destination", "date"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "lookup_booking",
      description: "Look up a customer booking by reference code and email.",
      parameters: {
        type: "object",
        properties: {
          reference: { type: "string" },
          email: { type: "string" },
        },
        required: ["reference", "email"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "fill_booking_form",
      description: "Prefill the booking form with passenger and contact information when the customer is already on a booking page and explicitly asks for help.",
      parameters: {
        type: "object",
        properties: {
          contactEmail: { type: "string" },
          contactPhone: { type: "string" },
          passengers: { type: "array" },
        },
        required: ["passengers"],
      },
    },
  },
];

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function includesAny(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword));
}

function buildWelcomeReply(language: SupportedChatLanguage, context?: ServiceAiRequestContext | null) {
  const pathname = context?.pathname || "";

  if (language === "en") {
    if (pathname.startsWith("/book/")) return "Michel de Souza, general manager. You are on the reservation page — send the missing passenger or contact detail and I guide the next step. You review and confirm; nothing is charged until you say so.";
    if (pathname.startsWith("/search")) return "Michel de Souza, general manager. These are live results — tell me what weighs most, price, schedule or baggage, and I rank Option 1 — Economy, Option 2 — Best value, Option 3 — Comfort for you.";
    if (pathname.startsWith("/cruzeiros")) return "Michel de Souza, general manager. Cruise we build as a package: flight 2 days before, hotel 2 nights before and 1 after. Tell me region and month and I line up the options.";
    if (pathname.startsWith("/universal")) return "Michel de Souza, general manager. Universal as a complete package — tickets, on-site hotel, flights. Tell me dates and how many travel and we compare before quoting.";
    return "Michel de Souza, general manager of Michel's Travel — at your service. I price flights live, build cruise and Universal packages and explain every fee upfront. Where do you want to go, and when?";
  }

  if (language === "es") {
    if (pathname.startsWith("/book/")) return "Michel de Souza, gerente general. Estás en la página de reserva — envíame el dato que falta del pasajero o del contacto y te guio en el siguiente paso. Tú revisas y confirmas; nada se cobra hasta que tú lo digas.";
    if (pathname.startsWith("/search")) return "Michel de Souza, gerente general. Estos son resultados en vivo — dime qué pesa más, precio, horario o equipaje, y te ordeno Opción 1 — Económica, Opción 2 — Mejor valor, Opción 3 — Confort.";
    if (pathname.startsWith("/cruzeiros")) return "Michel de Souza, gerente general. El crucero lo armamos como paquete: vuelo 2 días antes, hotel 2 noches antes y 1 después. Dime región y mes y te ordeno las opciones.";
    if (pathname.startsWith("/universal")) return "Michel de Souza, gerente general. Universal como paquete completo — entradas, hotel dentro del resort, vuelos. Dime fechas y cuántos viajan y comparamos antes de cotizar.";
    return "Michel de Souza, gerente general de Michel's Travel — a tu servicio. Cotizo vuelos en vivo, armo paquetes de crucero y Universal y explico cada cargo desde el inicio. ¿A dónde quieres ir y cuándo?";
  }

  if (pathname.startsWith("/book/")) return "Michel de Souza, gerente geral. Você está na página da reserva — me manda o dado que falta do passageiro ou do contato que eu guio o próximo passo. Você confere e confirma; nada é cobrado até você dizer.";
  if (pathname.startsWith("/search")) return "Michel de Souza, gerente geral. Isso aqui é resultado ao vivo — me diz o que pesa mais, preço, horário ou bagagem, que eu ordeno Opção 1 — Econômica, Opção 2 — Custo-benefício, Opção 3 — Conforto pra você.";
  if (pathname.startsWith("/cruzeiros")) return "Michel de Souza, gerente geral. Cruzeiro a gente monta como pacote: voo 2 dias antes, hotel 2 noites antes e 1 depois. Me diz região e mês que eu enfileiro as opções.";
  if (pathname.startsWith("/universal")) return "Michel de Souza, gerente geral. Universal como pacote completo — ingressos, hotel dentro do resort, voos. Me diz datas e quantos viajam que a gente compara antes de cotar.";
  return "Michel de Souza, gerente geral da Michel's Travel — às ordens. Precifico voo ao vivo, monto pacote de cruzeiro e Universal e explico cada taxa na frente. Pra onde você quer ir, e quando?";
}

export function buildServiceAiFallback(
  content: string,
  languageInput?: string | null,
  context?: ServiceAiRequestContext | null,
  historyUserTexts: string[] = [],
) {
  // Língua da frase manda; sessão (default PT) é só fallback.
  const language = miaDetectLang(content, normalizeChatLanguage(languageInput));
  const normalized = stripAccents(content).toLowerCase().trim();

  if (!normalized || /^(oi|ola|hello|hi|hola|buenas|bom dia|boa tarde|boa noite)$/.test(normalized)) {
    return { message: buildWelcomeReply(language, context), escalate: false };
  }

  if ((context?.pathname || "").startsWith("/book/") && includesAny(normalized, ["ajuda", "help", "ayuda", "form", "formulario", "reserva", "reservation", "payment", "pagamento"])) {
    return {
      message:
        language === "en"
          ? "You are on the reservation page — good, we are close. Send the passenger and contact details and I guide the form; you review every field and confirm before any payment."
          : language === "es"
            ? "Ya estás en la página de reserva — bien, estamos cerca. Envía los datos del pasajero y del contacto y te guio con el formulario; tú revisas cada campo y confirmas antes de cualquier pago."
            : "Você já está na página da reserva — bom, estamos perto. Manda os dados do passageiro e do contato que eu guio o preenchimento; você confere cada campo e confirma antes de qualquer pagamento.",
      escalate: false,
    };
  }

  if ((context?.pathname || "").startsWith("/search") && includesAny(normalized, ["compare", "comparar", "barato", "cheap", "mejor", "melhor", "horario", "schedule", "stops", "escalas", "bagagem", "equipaje", "baggage"])) {
    return {
      message:
        language === "en"
          ? "Live results on this page — I compare price, stops, schedule and baggage and rank Option 1 — Economy, Option 2 — Best value, Option 3 — Comfort. What weighs most for you?"
          : language === "es"
            ? "Resultados en vivo en esta página — comparo precio, escalas, horario y equipaje y ordeno Opción 1 — Económica, Opción 2 — Mejor valor, Opción 3 — Confort. ¿Qué pesa más para ti?"
            : "Resultado ao vivo nesta página — eu comparo preço, conexões, horário e bagagem e ordeno Opção 1 — Econômica, Opção 2 — Custo-benefício, Opção 3 — Conforto. O que pesa mais pra você?",
      escalate: false,
    };
  }

  const dialogue = dialogueReply([...historyUserTexts, content], language);
  if (dialogue) return { message: dialogue.message, escalate: false };

  return buildBasicChatResponse(content, language);
}

function buildContextPrompt(context?: ServiceAiRequestContext | null) {
  const pathname = typeof context?.pathname === "string" ? context.pathname.trim() : "";
  const search = typeof context?.search === "string" ? context.search.trim() : "";
  const serviceMode = typeof context?.serviceMode === "string" ? context.serviceMode.trim() : "";

  if (!pathname && !search && !serviceMode) return null;

  const lines = ["CURRENT PAGE CONTEXT:"];
  if (pathname) lines.push(`- Pathname: ${pathname}`);
  if (search) lines.push(`- Query string: ${search}`);
  if (serviceMode) lines.push(`- Service mode: ${serviceMode}`);
  return lines.join("\n");
}

export function buildServiceAiHistory(
  existingMessages: Array<{ role: string; content: string }>,
  mode: "support" | "agent",
  context?: ServiceAiRequestContext | null,
  knowledgeBaseContext?: string | null,
) {
  const history: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: mode === "agent" ? AGENT_SYSTEM_PROMPT : SUPPORT_SYSTEM_PROMPT },
    { role: "system", content: MIA_GUARDRAILS },
  ];

  if (knowledgeBaseContext) history.push({ role: "system", content: knowledgeBaseContext });

  const contextPrompt = buildContextPrompt(context);
  if (contextPrompt) history.push({ role: "system", content: contextPrompt });

  const userTexts = existingMessages.filter((m) => m.role === "user").map((m) => m.content);
  const stateContext = stateContextForPrompt(deriveTripState(userTexts));
  if (stateContext) history.push({ role: "system", content: stateContext });

  history.push(
    ...miaTrimHistory(existingMessages)
      .filter((message) => message.role === "user" || message.role === "assistant")
      .map((message) => ({
        role: message.role as "user" | "assistant",
        content: message.content,
      })),
  );

  return history;
}

export function getServiceAiClient(): ChatbotAiClientConfig {
  return serviceAiClient;
}

export function getServiceAiStatus(): ServiceAiStatus {
  return {
    ...getChatbotAiStatus(),
    service: "michel-gerente-ia",
    channel: "sales-support",
    capabilities: SERVICE_AI_CAPABILITIES,
  };
}

export async function createServiceAiSession(input: ServiceAiSessionInput = {}) {
  const [conversation] = await db
    .insert(conversations)
    .values({
      title: "Michel — gerente geral (IA)",
      visitorId: input.visitorId?.trim() || nanoid(10),
      language: normalizeChatLanguage(input.language),
      escalated: false,
      resolved: false,
    })
    .returning();

  return { sessionId: conversation.id, visitorId: conversation.visitorId };
}

export async function createServiceAiCompletionWithFallback(options: Record<string, unknown>) {
  // Cadeia MIA (2026-12-12): Gemini primário -> Groq reserva (prompt
  // curto) -> quem chama cai no fallback local seguro se tudo falhar.
  const completion: any = await createChatCompletionWithChain(options);
  // Ordem presidencial 2026-12-12: nenhum link externo de preço/venda sai da MIA.
  for (const choice of completion?.choices || []) {
    if (choice?.message?.content) choice.message.content = miaGuardInventedPriceOutput(stripExternalSalesLinks(choice.message.content));
  }
  return completion;
}

export async function createServiceAiStreamingCompletionWithFallback(options: Record<string, unknown>) {
  return createStreamingChatCompletionWithChain(options);
}
