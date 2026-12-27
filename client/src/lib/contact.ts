export const AGENCY_PHONE_TEL = "+18623501161";
export const AGENCY_PHONE_DISPLAY = "+1 (862) 350-1161";
export const AGENCY_EMAIL = "contact@michelstravel.agency";
export const AGENCY_WHATSAPP_NUMBER = "18623501161";
export const AGENCY_WHATSAPP_DISPLAY = AGENCY_PHONE_DISPLAY;

export type ContactLanguage = "pt" | "en" | "es";

type WhatsAppMessageOptions = {
  language?: ContactLanguage;
  topic?: string;
  details?: Array<string | null | undefined | false>;
};

export function buildWhatsAppMessage({
  language = "pt",
  topic,
  details = [],
}: WhatsAppMessageOptions = {}) {
  const intro =
    language === "en"
      ? "Hi, I came from the Michels Travel website and I want help with my trip."
      : language === "es"
        ? "Hola, vengo del sitio de Michels Travel y quiero ayuda con mi viaje."
        : "Ola, cheguei pelo site da Michels Travel e quero ajuda com a minha viagem.";

  const topicLabel =
    language === "en"
      ? "Topic"
      : language === "es"
        ? "Tema"
        : "Assunto";

  const filteredDetails = details
    .map((item) => (item || "").trim())
    .filter(Boolean);

  return [
    intro,
    topic ? `${topicLabel}: ${topic}` : null,
    ...filteredDetails,
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildWhatsAppHref(message?: string) {
  const query = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${AGENCY_WHATSAPP_NUMBER}${query}`;
}

/* ────────────────────────────────────────────────────────────────────
   P0-3 (Rodada 9 — VENDAS): ID de cotação + contexto compartilhado.
   O ID é opaco (MT- + 6 caracteres, sem dado pessoal) e serve para o
   agente ligar a conversa do WhatsApp à busca que a gerou. O
   QuoteContext é a fonte única do que vai na mensagem pré-preenchida.
   ──────────────────────────────────────────────────────────────────── */

export type QuoteTierKey = "economica" | "custo-beneficio" | "conforto";

export interface QuoteContext {
  /** Código IATA de origem (ex. "EWR"). */
  origin: string;
  /** Código IATA de destino (ex. "GRU"). */
  destination: string;
  /** Data de ida em ISO (yyyy-MM-dd) — o builder formata p/ exibição. */
  departDate?: string;
  /** Data de volta em ISO (yyyy-MM-dd). */
  returnDate?: string;
  /** Nº total de viajantes. */
  travelers?: number;
  /** Chave do tier escolhido no funil de 3 opções. */
  tier?: QuoteTierKey;
  /** Preço JÁ formatado pelo chamador (ex. "US$ 1.479") — nunca inventado. */
  priceLabel?: string;
  /** Companhia / resumo do voo, só com dados da API (ex. "United · 1 parada em Miami"). */
  flightSummary?: string;
  /** Nome do pacote (quando a cotação é de pacote, não de voo). */
  packageName?: string;
  /** Nº de noites do pacote. */
  packageNights?: number;
}

const QUOTE_ID_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function randomQuoteChar(): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return QUOTE_ID_ALPHABET[buf[0] % QUOTE_ID_ALPHABET.length];
  }
  return QUOTE_ID_ALPHABET[Math.floor(Math.random() * QUOTE_ID_ALPHABET.length)];
}

/** Gera um ID de cotação opaco: `MT-` + 6 caracteres alfanuméricos
    (sem 0/O/1/I, p/ não confundir na leitura). Mistura timestamp com
    aleatório; não contém nenhum dado pessoal nem da viagem. */
export function generateQuoteId(now: number = Date.now()): string {
  const first = QUOTE_ID_ALPHABET[Math.floor(now / 1000) % QUOTE_ID_ALPHABET.length];
  let rest = "";
  for (let i = 0; i < 5; i++) rest += randomQuoteChar();
  return `MT-${first}${rest}`;
}

const TIER_LABELS: Record<QuoteTierKey, Record<ContactLanguage, string>> = {
  economica: { pt: "Econômica", en: "Budget", es: "Económica" },
  "custo-beneficio": { pt: "Custo-benefício", en: "Best value", es: "Mejor valor" },
  conforto: { pt: "Conforto", en: "Comfort", es: "Comodidad" },
};

function formatQuoteDate(iso: string | undefined, language: ContactLanguage): string | null {
  if (!iso) return null;
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  const [, year, month, day] = match;
  if (language === "en") {
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${monthNames[Number(month) - 1]} ${Number(day)}, ${year}`;
  }
  return `${day}/${month}/${year}`;
}

/** Mensagem estruturada de cotação p/ WhatsApp, a partir do
    QuoteContext + ID. Todas as linhas vêm do contexto; o que não foi
    informado é omitido (nunca inventado). */
export function buildQuoteWhatsAppMessage(
  ctx: QuoteContext,
  opts: { language?: ContactLanguage; quoteId?: string } = {},
): string {
  const language = opts.language || "pt";
  const quoteId = opts.quoteId || generateQuoteId();
  const intro =
    language === "en"
      ? "Hi Michel's Travel! I want this quote:"
      : language === "es"
        ? "¡Hola Michel's Travel! Quiero esta cotización:"
        : "Olá Michel's Travel! Quero esta cotação:";
  const labels = {
    quoteId: language === "en" ? "Quote ID" : language === "es" ? "ID de cotización" : "ID da cotação",
    option: language === "en" ? "Option" : language === "es" ? "Opción" : "Opção",
    route: language === "en" ? "Route" : language === "es" ? "Ruta" : "Rota",
    depart: language === "en" ? "Departure" : language === "es" ? "Salida" : "Ida",
    ret: language === "en" ? "Return" : language === "es" ? "Regreso" : "Volta",
    travelers: language === "en" ? "Travelers" : language === "es" ? "Viajeros" : "Viajantes",
    price: language === "en" ? "Price" : language === "es" ? "Precio" : "Preço",
    flight: language === "en" ? "Flight" : language === "es" ? "Vuelo" : "Voo",
    pkg: language === "en" ? "Package" : language === "es" ? "Paquete" : "Pacote",
    nights: language === "en" ? "nights" : language === "es" ? "noches" : "noites",
  };
  const lines: Array<string | null | undefined | false> = [
    intro,
    `${labels.quoteId}: ${quoteId}`,
    ctx.tier ? `${labels.option}: ${TIER_LABELS[ctx.tier][language]}` : null,
    ctx.packageName
      ? `${labels.pkg}: ${ctx.packageName}${ctx.packageNights ? ` — ${ctx.packageNights} ${labels.nights}` : ""}`
      : `${labels.route}: ${ctx.origin} → ${ctx.destination}`,
    formatQuoteDate(ctx.departDate, language)
      ? `${labels.depart}: ${formatQuoteDate(ctx.departDate, language)}`
      : null,
    formatQuoteDate(ctx.returnDate, language)
      ? `${labels.ret}: ${formatQuoteDate(ctx.returnDate, language)}`
      : null,
    ctx.travelers ? `${labels.travelers}: ${ctx.travelers}` : null,
    ctx.flightSummary ? `${labels.flight}: ${ctx.flightSummary}` : null,
    ctx.priceLabel ? `${labels.price}: ${ctx.priceLabel}` : null,
  ];
  return lines.filter(Boolean).join("\n");
}

/** Atalho: href wa.me com a mensagem estruturada da cotação. */
export function buildQuoteWhatsAppHref(
  ctx: QuoteContext,
  opts: { language?: ContactLanguage; quoteId?: string } = {},
): string {
  return buildWhatsAppHref(buildQuoteWhatsAppMessage(ctx, opts));
}

