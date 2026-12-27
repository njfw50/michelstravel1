import { useEffect, useRef, useState, type ReactNode } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { buildWhatsAppHref } from "@/lib/contact";

/**
 * Chat do gerente — Michel de Souza, gerente geral (IA da agência).
 * Ordem do presidente 2026-12-11: IA do site o mais próxima do gerente.
 * Sugere e ajuda; cliente confirma. Humano sempre a um clique (WhatsApp).
 * Textos: Marcos. Aplicação: Marina.
 */

type Msg = { role: "user" | "assistant"; content: string };

/* Memória do cliente logado (presidente 21/dez/2026 09:11): a
   memória já vive no perfil dele; a MIA busca (/api/mia/memory),
   lê e exibe aqui na tela — nada escondido, editar/apagar é no
   perfil. Anônimo não tem memória exibida. */
type MiaMemory = {
  hasMemory: boolean; firstName: string | null; language: string | null;
  homeAirport: string | null; preferredDestinations: string[];
  seat: string | null; meal: string | null; cabin: string | null;
  currency: string | null; seniorMode: boolean; bagsPreference: string | null;
  connectionTolerance: string | null; accessibility: string | null;
  travelers: string[]; loyaltyPrograms: string[];
  priceAlerts: Array<{ origin: string; destination: string; maxPrice: number | null }>;
};

const MEMORY_COPY = {
  pt: {
    title: "O que eu lembro de você", edit: "Ver e editar no meu perfil",
    home: "Aeroporto de casa", destinations: "Destinos preferidos", cabin: "Cabine",
    seat: "Assento", meal: "Refeição", bags: "Bagagem", connections: "Conexões",
    currency: "Moeda", senior: "Modo sênior", accessibility: "Acessibilidade",
    travelers: "Viajantes salvos", loyalty: "Fidelidade", alerts: "Alertas de preço",
    values: { window: "Janela", aisle: "Corredor", middle: "Meio", economy: "Econômica", premium_economy: "Premium econômica", business: "Executiva", first: "Primeira classe", vegetarian: "Vegetariana", vegan: "Vegana", kosher: "Kosher", halal: "Halal", gluten_free: "Sem glúten", diabetic: "Diabética", child: "Infantil", carry_on: "Só mão", checked: "Despachada", light: "Leve", direct: "Direto", few: "Poucas", any: "Qualquer" } as Record<string, string>,
  },
  en: {
    title: "What I remember about you", edit: "View and edit in my profile",
    home: "Home airport", destinations: "Preferred destinations", cabin: "Cabin",
    seat: "Seat", meal: "Meal", bags: "Bags", connections: "Connections",
    currency: "Currency", senior: "Senior mode", accessibility: "Accessibility",
    travelers: "Saved travelers", loyalty: "Loyalty", alerts: "Price alerts",
    values: { window: "Window", aisle: "Aisle", middle: "Middle", economy: "Economy", premium_economy: "Premium economy", business: "Business", first: "First class", vegetarian: "Vegetarian", vegan: "Vegan", kosher: "Kosher", halal: "Halal", gluten_free: "Gluten-free", diabetic: "Diabetic", child: "Child", carry_on: "Carry-on only", checked: "Checked", light: "Light", direct: "Direct", few: "Few", any: "Any" } as Record<string, string>,
  },
  es: {
    title: "Lo que recuerdo de ti", edit: "Ver y editar en mi perfil",
    home: "Aeropuerto de casa", destinations: "Destinos preferidos", cabin: "Cabina",
    seat: "Asiento", meal: "Comida", bags: "Equipaje", connections: "Conexiones",
    currency: "Moneda", senior: "Modo senior", accessibility: "Accesibilidad",
    travelers: "Viajeros guardados", loyalty: "Fidelidad", alerts: "Alertas de precio",
    values: { window: "Ventana", aisle: "Pasillo", middle: "Medio", economy: "Económica", premium_economy: "Premium económica", business: "Ejecutiva", first: "Primera clase", vegetarian: "Vegetariana", vegan: "Vegana", kosher: "Kosher", halal: "Halal", gluten_free: "Sin gluten", diabetic: "Diabética", child: "Infantil", carry_on: "Solo mano", checked: "Facturada", light: "Ligero", direct: "Directo", few: "Pocas", any: "Cualquiera" } as Record<string, string>,
  },
} as const;

function memoryLines(memory: MiaMemory, lang: string): Array<[string, string]> {
  const c = MEMORY_COPY[(lang as keyof typeof MEMORY_COPY)] ?? MEMORY_COPY.pt;
  const v = (x: string | null) => (x ? c.values[x] || x : "");
  const lines: Array<[string, string]> = [];
  if (memory.homeAirport) lines.push([c.home, memory.homeAirport]);
  if (memory.preferredDestinations.length) lines.push([c.destinations, memory.preferredDestinations.join(", ")]);
  if (memory.cabin) lines.push([c.cabin, v(memory.cabin)]);
  if (memory.seat) lines.push([c.seat, v(memory.seat)]);
  if (memory.meal) lines.push([c.meal, v(memory.meal)]);
  if (memory.bagsPreference) lines.push([c.bags, v(memory.bagsPreference)]);
  if (memory.connectionTolerance) lines.push([c.connections, v(memory.connectionTolerance)]);
  if (memory.currency) lines.push([c.currency, memory.currency]);
  if (memory.seniorMode) lines.push([c.senior, "✓"]);
  if (memory.accessibility) lines.push([c.accessibility, memory.accessibility]);
  if (memory.travelers.length) lines.push([c.travelers, memory.travelers.join(", ")]);
  if (memory.loyaltyPrograms.length) lines.push([c.loyalty, memory.loyaltyPrograms.join(", ")]);
  if (memory.priceAlerts.length) lines.push([c.alerts, memory.priceAlerts.map((a) => `${a.origin} → ${a.destination}${a.maxPrice ? ` · US$${a.maxPrice}` : ""}`).join("; ")]);
  return lines;
}

const COPY = {
  pt: {
    open: "Fale conosco",
    title: "Michel de Souza",
    subtitle: "Gerente geral · IA da Michel's Travel",
    welcome:
      "Michel de Souza, gerente geral — às ordens. Coto voo para as suas datas, monto pacote de cruzeiro e Universal e explico cada taxa na frente. Pra onde você quer ir, e quando?",
    placeholder: "Origem, destino e datas…",
    send: "Enviar",
    human: "Falar com humano no WhatsApp",
    error: "Estou aqui. Me conta a viagem em frase inteira: de onde, pra onde, quando e quem viaja.",
    escalated: "Equipe humana notificada. Enquanto isso, sigo aqui com você.",
  },
  en: {
    open: "Contact us",
    title: "Michel de Souza",
    subtitle: "General manager · Michel's Travel AI",
    welcome:
      "Michel de Souza, general manager — at your service. I price flights for your dates, build cruise and Universal packages and explain every fee upfront. Where do you want to go, and when?",
    placeholder: "Origin, destination and dates…",
    send: "Send",
    human: "Talk to a human on WhatsApp",
    error: "I am here. Tell me the trip in a full sentence: from where, to where, when and who is traveling.",
    escalated: "Human team notified. Meanwhile, I stay here with you.",
  },
  es: {
    open: "Contáctanos",
    title: "Michel de Souza",
    subtitle: "Gerente general · IA de Michel's Travel",
    welcome:
      "Michel de Souza, gerente general — a tu servicio. Cotizo vuelos para tus fechas, armo paquetes de crucero y Universal y explico cada cargo desde el inicio. ¿A dónde quieres ir y cuándo?",
    placeholder: "Origen, destino y fechas…",
    send: "Enviar",
    human: "Hablar con un humano por WhatsApp",
    error: "Estoy aquí. Cuéntame el viaje en una frase completa: desde dónde, hacia dónde, cuándo y quién viaja.",
    escalated: "Equipo humano notificado. Mientras tanto, sigo aquí contigo.",
  },
} as const;


/** Fallback local fluido: MIA conversa mesmo sem LLM/KB/banco. Nunca erro seco, nunca empurra WhatsApp. */
function localReply(content: string): string {
  const t = content.toLowerCase();
  const es = /\b(hola|gracias|quiero|viajar a|desde|somos|cu[aá]nto)\b/.test(t);
  const en = /\b(hello|hi|hey|thanks|i want|travel to|from|how much)\b/.test(t);
  const greet = /^\s*(oi|ol[aá]|hola|hello|hi|hey|bom dia|boa tarde|boa noite|buenas)\b/.test(t) && t.length < 30;
  if (greet) return es ? "¡Hola! Soy MIA, de Michel's Travel. Cuéntame tu viaje: ¿desde dónde, hacia dónde y cuándo?" : en ? "Hello! I am MIA, from Michel's Travel. Tell me your trip: from where, to where and when?" : "Oi! Sou a MIA, da Michel's Travel. Me conta sua viagem: de onde, pra onde e quando?";
  if (/taxa|fee|cargo|cuesta|quanto.*(cobram|custa)/.test(t)) return es ? "Nuestra tarifa: vuelo internacional US$75 por pasajero; doméstico US$40, máximo 4 por reserva. Siempre informada antes de cerrar, sin sorpresas. ¿Para dónde viajas?" : en ? "Our fee: international flight US$75 per passenger; domestic US$40, capped at 4 per booking. Always shown before closing, no surprises. Where are you traveling?" : "Nossa taxa: voo internacional US$75 por passageiro; doméstico US$40, no máximo 4 por reserva. Sempre informada antes de fechar, sem surpresa. Pra onde você viaja?";
  const dest = t.match(/(?:pra|para|a|to|hacia)\s+([a-záéíóúãõç ]{3,30}?)(?:\s+em|\s+en|\s+in|\s+de|\s+dia|\s+el|\s+on|,|$)/)?.[1]?.trim();
  const origin = t.match(/(?:de|desde|from|saindo de)\s+([a-záéíóúãõç ]{3,25}?)(?:\s+pra|\s+para|\s+a|\s+to|,|$)/)?.[1]?.trim();
  if (dest || /viaj|voo|flight|vuelo|cruzeiro|crucero|cruise|universal|hotel/.test(t)) {
    const parts = [origin && (es?`desde ${origin}`:en?`from ${origin}`:`de ${origin}`), dest && (es?`hacia ${dest}`:en?`to ${dest}`:`pra ${dest}`)].filter(Boolean).join(" ");
    return es ? `Entendido${parts?": "+parts:""}. ¿Qué fechas y cuántos viajan? Confirmo todo contigo antes de buscar el precio para tus fechas.` : en ? `Got it${parts?": "+parts:""}. What dates and how many travelers? I confirm everything with you before searching prices for your dates.` : `Entendi${parts?": "+parts:""}. Quais as datas e quantos viajam? Confirmo tudo com você antes de buscar o preço para as suas datas.`;
  }
  return es ? "Te escucho. Cuéntame en una frase completa: desde dónde, hacia dónde, cuándo y quién viaja — y armo las opciones contigo." : en ? "I am listening. Tell me in one full sentence: from where, to where, when and who is traveling — and I will build the options with you." : "Estou te ouvindo. Me conta numa frase inteira: de onde, pra onde, quando e quem viaja — e eu monto as opções com você.";
}


/** Resposta da MIA com rota/data vira cartão selecionável — nunca
 *  URL crua com parâmetros ao cliente (ordem presidente 15/dez).
 *  Um cartão por perna: origem→destino, data, passageiros e botão
 *  interno. Link interno comum vira clique; externo fica texto. */
const CARD_COPY = {
  pt: { leg: "Trecho", pax: (n: string) => `${n} ${n === "1" ? "passageiro" : "passageiros"}`, cta: "Ver voos deste trecho", round: "Ida e volta", cabin: { economy: "Econômica", premium_economy: "Premium econômica", business: "Executiva", first: "Primeira classe" } as Record<string, string> },
  en: { leg: "Leg", pax: (n: string) => `${n} ${n === "1" ? "traveler" : "travelers"}`, cta: "See flights for this leg", round: "Round trip", cabin: { economy: "Economy", premium_economy: "Premium economy", business: "Business", first: "First class" } as Record<string, string> },
  es: { leg: "Tramo", pax: (n: string) => `${n} ${n === "1" ? "pasajero" : "pasajeros"}`, cta: "Ver vuelos de este tramo", round: "Ida y vuelta", cabin: { economy: "Económica", premium_economy: "Premium económica", business: "Ejecutiva", first: "Primera clase" } as Record<string, string> },
} as const;

/** Idioma do cartão = idioma da conversa (texto da resposta), não o
 *  idioma da interface — cartão EN em conversa PT era defeito real. */
function detectCardLang(content: string, fallback: string): string {
  const t = content.toLowerCase();
  const score = {
    pt: (t.match(/\b(perfeito|voo|passageiros?|econômica|executiva|primeira classe|ida e volta|só ida|veja|opções)\b/g) || []).length,
    en: (t.match(/\b(perfect|flight|travelers?|economy|business|first class|round trip|one way|here are|options)\b/g) || []).length,
    es: (t.match(/\b(perfecto|vuelo|pasajeros?|económica|ejecutiva|primera clase|ida y vuelta|solo ida|mira|opciones)\b/g) || []).length,
  };
  const best = (Object.entries(score).sort((a, b) => b[1] - a[1])[0]);
  return best && best[1] > 0 ? best[0] : fallback;
}

function fmtCardDate(iso: string | null, lang: string): string {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(lang === "en" ? "en-US" : lang === "es" ? "es-ES" : "pt-BR", {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
  }).format(d);
}

function renderContent(content: string, uiLang: string) {
  const lang = detectCardLang(content, uiLang);
  const copy = CARD_COPY[(lang as keyof typeof CARD_COPY)] ?? CARD_COPY.pt;
  const pattern = /\[([^\]]+)\]\((\/[^)\s]*|(?:https:\/\/)?(?:www\.)?michelstravel\.com[^)\s]*)\)|((?:https:\/\/)?(?:www\.)?michelstravel\.com\/[^\s)]*)|(\/(?:pacotes|search|cruzeiros|destinos|universal|hoteis|senior|mia|about|blog|travel-guide|insurance|visa-support|vip-services|assistance)(?:\?[^\s)]*)?)/g;
  const parts: Array<string | ReactNode> = [];
  let last = 0; let m: RegExpExecArray | null; let k = 0; let legNo = 0;
  // Botão/cartão no meio da frase não deixa pontuação solta depois
  // ("Veja aqui [VER PACOTES] ." — vigia 18/dez 20h).
  let prevButton = false;
  const stripOrphan = (s: string) => (prevButton ? s.replace(/^\s*[.,;:!?]+\s*/, " ") : s);
  while ((m = pattern.exec(content))) {
    // Ponto final da frase não entra no link: ".../cruzeiros." virava
    // 404 (vigia 18/dez 18h, verificado ao vivo).
    const rawFull = m[2] || m[3] || m[4] || "";
    const raw = m[2] ? rawFull : rawFull.replace(/[.,;:!?]+$/, "");
    const href = raw.replace(/^(?:https:\/\/)?(?:www\.)?michelstravel\.com/, "") || "/";
    const isSearch = href.startsWith("/search");
    if (m.index > last) {
      let text = stripOrphan(content.slice(last, m.index));
      text = text.replace(/\s*[:·—-]\s*$/, " ").trimEnd() + (text.trim() ? " " : "");
      if (text) parts.push(text);
    }
    if (isSearch) {
      legNo += 1;
      const q = new URLSearchParams(href.split("?")[1] || "");
      const origin = q.get("origin") || "";
      const destination = q.get("destination") || "";
      const date = fmtCardDate(q.get("date"), lang);
      const ret = fmtCardDate(q.get("returnDate"), lang);
      const pax = q.get("passengers") || q.get("adults") || "";
      const cabin = copy.cabin[q.get("cabinClass") || ""] || "";
      parts.push(
        <span key={k++} className="my-2 block rounded-[5px] border border-white/15 bg-[#123a8f]/50 p-3 shadow-sm">
          <span className="block text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">{copy.leg} {legNo}</span>
          <span className="mt-1 block text-base font-black tracking-tight text-white">
            {origin} <span aria-hidden>→</span> {destination}
          </span>
          <span className="mt-0.5 block text-xs font-semibold tabular-nums text-slate-300">
            {[date, ret ? `${copy.round}: ${ret}` : "", pax ? copy.pax(pax) : "", cabin].filter(Boolean).join(" · ")}
          </span>
          <a href={href} className="mt-2 inline-flex min-h-10 items-center rounded-[5px] bg-[#0B1B3A] px-3 text-[11px] font-black uppercase tracking-widest text-white hover:bg-[#12295c] focus-visible:ring-2 focus-visible:ring-[#E8B65D]">
            {copy.cta}
          </a>
        </span>,
      );
    } else {
      // Link interno vira botão com nome do serviço — nunca o caminho
      // cru "/cruzeiros" na tela do cliente (vigia 18/dez 14h).
      const PAGE_LABEL: Record<string, Record<string, string>> = {
        "/cruzeiros": { pt: "Ver cruzeiros", en: "See cruises", es: "Ver cruceros" },
        "/pacotes": { pt: "Ver pacotes", en: "See packages", es: "Ver paquetes" },
        "/universal": { pt: "Ver Universal Orlando", en: "See Universal Orlando", es: "Ver Universal Orlando" },
        "/hoteis": { pt: "Ver hotéis", en: "See hotels", es: "Ver hoteles" },
        "/destinos": { pt: "Ver destinos", en: "See destinations", es: "Ver destinos" },
        "/senior": { pt: "Atendimento sênior", en: "Senior assistance", es: "Atención senior" },
        "/mia": { pt: "Continuar com a MIA", en: "Continue with MIA", es: "Continuar con MIA" },
        "/blog": { pt: "Ver o guia de viagens", en: "See the travel guide", es: "Ver la guía de viajes" },
        "/about": { pt: "Sobre a Michel's Travel", en: "About Michel's Travel", es: "Sobre Michel's Travel" },
        "/travel-guide": { pt: "Ver guia de viagem", en: "View travel guide", es: "Ver guía de viaje" },
        "/insurance": { pt: "Seguro viagem", en: "Travel insurance", es: "Seguro de viaje" },
        "/visa-support": { pt: "Vistos e documentos", en: "Visas and documents", es: "Visas y documentos" },
        "/vip-services": { pt: "Serviços VIP", en: "VIP services", es: "Servicios VIP" },
        "/assistance": { pt: "Assistência especial", en: "Special assistance", es: "Asistencia especial" },
      };
      const page = href.split("?")[0];
      const label = m[1] || PAGE_LABEL[page]?.[lang] || PAGE_LABEL[page]?.pt || "Ver opções";
      parts.push(
        <a key={k++} href={href} className="my-1 inline-flex min-h-10 items-center rounded-[5px] bg-[#0B1B3A] px-3 text-[11px] font-black uppercase tracking-widest text-white hover:bg-[#12295c] focus-visible:ring-2 focus-visible:ring-[#E8B65D]">{label}</a>,
      );
    }
    last = m.index + m[0].length - (rawFull.length - raw.length);
    prevButton = true;
  }
  if (last < content.length) {
    const tail = stripOrphan(content.slice(last));
    if (tail.trim()) parts.push(tail);
  }
  return parts.length ? parts : content;
}

export default function MichelChat({ embedded = false, fill = false, contextRef }: { embedded?: boolean; fill?: boolean; contextRef?: string } = {}) {
  const { language } = useI18n();
  const baseCopy = COPY[language as keyof typeof COPY] ?? COPY.pt;
  const copy = embedded ? { ...baseCopy, title: "MIA — Michel's Intelligent Assistant", subtitle: baseCopy.subtitle.replace("Michel de Souza", "MIA") } : baseCopy;
  const [open, setOpen] = useState(embedded);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState(() => {
    // Tela final -> MIA já com código MT e contexto da reserva (23:47).
    try {
      const q = new URLSearchParams(window.location.search);
      const ref = contextRef || q.get("ref");
      if (ref && (contextRef || q.get("contexto") === "confirmacao-reserva")) {
        return `Quero confirmar minha reserva ${ref}.`;
      }
    } catch { /* sem contexto */ }
    return "";
  });
  const [busy, setBusy] = useState(false);
  const [memory, setMemory] = useState<MiaMemory | null>(null);
  const sessionRef = useRef<string | null>(null);

  // MIA busca e lê a memória do perfil ao abrir — só logado (401 =
  // anônimo, nenhum cartão aparece). Falha de rede não quebra o chat.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    fetch("/api/mia/memory", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (alive && data?.memory?.hasMemory) setMemory(data.memory); })
      .catch(() => { /* sem memória exibida, conversa segue */ });
    return () => { alive = false; };
  }, [open]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, open]);

  async function ensureSession(): Promise<string> {
    if (sessionRef.current) return sessionRef.current;
    const res = await fetch("/api/chatbot/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language }),
    });
    const data = await res.json();
    sessionRef.current = data.sessionId;
    return data.sessionId;
  }

  async function send() {
    const content = input.trim();
    if (!content || busy) return;
    setInput("");
    setBusy(true);
    setMessages((m) => [...m, { role: "user", content }, { role: "assistant", content: "" }]);
    try {
      const sessionId = await ensureSession();
      const res = await fetch("/api/chatbot/agent-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          content,
          context: { pathname: window.location.pathname, search: window.location.search },
        }),
      });
      if (!res.body) throw new Error("no stream");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let text = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          try {
            const event = JSON.parse(line.slice(5).trim());
            if (event.content) {
              text += event.content;
              const shown = text.replace(/^\[ESCALATE\]\s*/, "");
              setMessages((m) => [...m.slice(0, -1), { role: "assistant", content: shown }]);
            }
            if (event.done && event.escalated) {
              setMessages((m) => [...m, { role: "assistant", content: copy.escalated }]);
            }
          } catch {
            /* linha parcial do stream */
          }
        }
      }
      if (!text) throw new Error("empty");
    } catch {
      setMessages((m) => [...m.slice(0, -1), { role: "assistant", content: localReply(content) }]);
    } finally {
      setBusy(false);
    }
  }

  if (!open && !embedded) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={copy.open}
        className="fixed bottom-5 right-5 z-50 flex min-h-12 items-center gap-2 rounded-full bg-[#0B1B3A] px-5 py-3 text-sm font-semibold text-white shadow-lg hover:bg-[#12295c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8B65D]"
      >
        <MessageCircle className="h-5 w-5" aria-hidden />
        {copy.open}
      </button>
    );
  }

  return (
    <section
      aria-label={copy.title}
      className={fill ? "flex h-full min-h-0 w-full flex-col overflow-hidden rounded-[5px] border border-white/10 bg-[#0a1f4d]/80 shadow-xl" : embedded ? "flex h-[min(680px,calc(100dvh-220px))] w-full flex-col overflow-hidden rounded-[5px] border border-white/10 bg-[#0a1f4d]/80 shadow-xl" : "fixed bottom-5 right-5 z-50 flex h-[min(560px,calc(100dvh-40px))] w-[min(380px,calc(100vw-24px))] flex-col overflow-hidden rounded-[5px] border border-white/10 bg-[#0a1f4d] shadow-2xl"}
    >
      <header className="flex shrink-0 items-center justify-between bg-[#0B1B3A] px-4 py-3 text-white">
        <div>
          <p className="text-sm font-bold leading-tight">{copy.title}</p>
          <p className="text-xs leading-tight text-slate-200">{copy.subtitle}</p>
        </div>
        {!embedded && (<button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Fechar"
          className="rounded-full p-2 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8B65D]"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>)}
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#04122e]/60 px-4 py-4">
        <p className="max-w-[88%] rounded-[5px] border border-white/10 bg-white/10 px-3 py-2 text-sm leading-relaxed text-white shadow-sm">
          {copy.welcome}
        </p>
        {memory && (
          <div data-testid="card-mia-memory" className="max-w-[88%] rounded-[5px] border border-amber-300/40 bg-[#123a8f]/50 px-3 py-2.5 text-sm text-white shadow-sm">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">
              {(MEMORY_COPY[(language as keyof typeof MEMORY_COPY)] ?? MEMORY_COPY.pt).title}
              {memory.firstName ? ` · ${memory.firstName}` : ""}
            </p>
            <dl className="mt-1.5 space-y-1">
              {memoryLines(memory, language).map(([label, value]) => (
                <div key={label} className="flex flex-wrap gap-x-2 leading-snug">
                  <dt className="font-bold text-slate-300">{label}:</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <a href="/profile?tab=preferences" className="mt-2 inline-flex min-h-10 items-center rounded-[5px] bg-[#0B1B3A] px-3 text-[11px] font-black uppercase tracking-widest text-white hover:bg-[#12295c] focus-visible:ring-2 focus-visible:ring-[#E8B65D]">
              {(MEMORY_COPY[(language as keyof typeof MEMORY_COPY)] ?? MEMORY_COPY.pt).edit}
            </a>
          </div>
        )}
        {messages.map((msg, i) => (
          <p
            key={i}
            className={
              msg.role === "user"
                ? "ml-auto max-w-[88%] whitespace-pre-wrap rounded-[5px] border border-amber-300/40 bg-amber-400/15 px-3 py-2 text-sm leading-relaxed text-white"
                : "max-w-[88%] whitespace-pre-wrap rounded-[5px] border border-white/10 bg-white/10 px-3 py-2 text-sm leading-relaxed text-white shadow-sm"
            }
          >
            {msg.content ? renderContent(msg.content, language) : "…"}
          </p>
        ))}
      </div>

      {!embedded && (<a
        href={buildWhatsAppHref()}
        target="_blank"
        rel="noreferrer"
        className="block bg-[#0a1f4d] px-4 py-2 text-center text-xs font-semibold text-white underline decoration-[#E8B65D] decoration-2 underline-offset-4"
      >
        {copy.human} · (862) 350-1161
      </a>)}

      <div className="flex shrink-0 items-center gap-2 border-t border-white/10 bg-[#0a1f4d] px-3 py-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void send();
          }}
          placeholder={copy.placeholder}
          aria-label={copy.placeholder}
          className="min-h-12 flex-1 rounded-[5px] border border-white/20 bg-[#04122e] px-3 text-base text-white placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        />
        <button
          type="button"
          onClick={() => void send()}
          disabled={busy || !input.trim()}
          aria-label={copy.send}
          className="flex min-h-12 min-w-12 items-center justify-center rounded-[5px] bg-amber-400 text-[#0a1f4d] disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <Send className="h-5 w-5" aria-hidden />
        </button>
      </div>
    </section>
  );
}
