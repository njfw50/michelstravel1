// CruiseSearchForm — formulário de busca de cruzeiro (ordem do presidente 17/dez/2026 22:29 EST)
// Base de busca: CB Agent Tools (bastidor — NUNCA aparece pro cliente; white-label Michel's Travel).
// Fluxo: cliente preenche → POST /api/cruise-requests → protocolo MT-CRZ-XXXXXX →
// fila aciona o Muse, que busca pessoalmente no CB Agent Tools e retorna cotação
// datada em tiers (Econômica / Custo-benefício / Conforto) por e-mail/canal do cliente.
// Fechamento e pagamento: presidente. Sem promessa de preço antes de verificar.
// Textos finais: Marcos. Design final: Léo. Formulário funcional não espera os dois.
// Mobile primeiro, border-radius 5px, cartões de opção (padrão flashcard/Sênior).

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Ship, CheckCircle2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { LocalizedDateInput } from "@/components/LocalizedDateInput";

const L = {
  pt: { title: "Buscar meu cruzeiro", intro: "Conte pra gente o que você procura. Buscamos pessoalmente nas companhias e devolvemos a cotação com preços verificados — sem compromisso e sem pagar nada agora.", region: "Para onde você quer navegar?", month: "Mês da viagem", exactDate: "Data exata (se já souber)", port: "Porto de embarque preferido", portPh: "Ex.: Miami, Nova York…", nights: "Quantas noites?", adults: "Adultos", kids: "Crianças (idades)", kidsPh: "Ex.: 7, 12 — deixe vazio se não houver", cabin: "Tipo de cabine", budget: "Orçamento por pessoa", name: "Seu nome *", email: "Seu e-mail *", phone: "WhatsApp (opcional)", notes: "Algo mais que devemos saber?", notesPh: "Companhia preferida, ocasião especial, acessibilidade…", submit: "Pedir cotação do cruzeiro", sending: "Enviando…", fine: "Ao enviar, você recebe um protocolo e a cotação verificada por e-mail. Preço final só após verificação de disponibilidade; fechamento com a Michel's Travel.", doneTitle: "Pedido recebido!", doneA: "Seu protocolo é", doneB: "Nossa equipe vai buscar as melhores opções de cruzeiro para o seu perfil e enviar a cotação com preços verificados e data de validade para", doneC: "Nenhum preço é prometido antes dessa verificação — e você não paga nada agora.", error: "Não conseguimos enviar agora. Tente de novo em instantes ou fale com a gente no WhatsApp (862) 350-1161.", regions: { caribe: "Caribe", mediterraneo: "Mediterrâneo", "europa-norte": "Europa do Norte", "america-do-sul": "América do Sul", alaska: "Alasca", outra: "Outra / ainda não sei" }, cabins: { interna: "Interna", externa: "Externa (janela)", varanda: "Varanda", suite: "Suíte", qualquer: "Qualquer uma" }, budgets: { "ate-1000": "Até US$ 1.000 / pessoa", "1000-2000": "US$ 1.000–2.000 / pessoa", "2000-3500": "US$ 2.000–3.500 / pessoa", "3500-mais": "Acima de US$ 3.500 / pessoa", aberto: "Aberto a sugestões" } },
  en: { title: "Find my cruise", intro: "Tell us what you are looking for. We search the cruise lines personally and send back a quote with verified prices — no commitment and nothing to pay now.", region: "Where do you want to sail?", month: "Travel month", exactDate: "Exact date (if you know it)", port: "Preferred departure port", portPh: "E.g.: Miami, New York…", nights: "How many nights?", adults: "Adults", kids: "Children (ages)", kidsPh: "E.g.: 7, 12 — leave blank if none", cabin: "Cabin type", budget: "Budget per person", name: "Your name *", email: "Your email *", phone: "WhatsApp (optional)", notes: "Anything else we should know?", notesPh: "Preferred cruise line, special occasion, accessibility…", submit: "Request my cruise quote", sending: "Sending…", fine: "When you submit, you receive a protocol number and the verified quote by email. Final price only after availability is verified; booking closes with Michel's Travel.", doneTitle: "Request received!", doneA: "Your protocol is", doneB: "Our team will search the best cruise options for your profile and send the quote with verified prices and validity date to", doneC: "No price is promised before that verification — and you pay nothing now.", error: "We could not send it now. Please try again in a moment or reach us on WhatsApp (862) 350-1161.", regions: { caribe: "Caribbean", mediterraneo: "Mediterranean", "europa-norte": "Northern Europe", "america-do-sul": "South America", alaska: "Alaska", outra: "Other / not sure yet" }, cabins: { interna: "Interior", externa: "Ocean view (window)", varanda: "Balcony", suite: "Suite", qualquer: "Any" }, budgets: { "ate-1000": "Up to US$ 1,000 / person", "1000-2000": "US$ 1,000–2,000 / person", "2000-3500": "US$ 2,000–3,500 / person", "3500-mais": "Over US$ 3,500 / person", aberto: "Open to suggestions" } },
  es: { title: "Buscar mi crucero", intro: "Cuéntanos qué buscas. Buscamos personalmente en las navieras y devolvemos la cotización con precios verificados — sin compromiso y sin pagar nada ahora.", region: "¿Hacia dónde quieres navegar?", month: "Mes del viaje", exactDate: "Fecha exacta (si ya la sabes)", port: "Puerto de embarque preferido", portPh: "Ej.: Miami, Nueva York…", nights: "¿Cuántas noches?", adults: "Adultos", kids: "Niños (edades)", kidsPh: "Ej.: 7, 12 — déjalo vacío si no hay", cabin: "Tipo de cabina", budget: "Presupuesto por persona", name: "Tu nombre *", email: "Tu correo *", phone: "WhatsApp (opcional)", notes: "¿Algo más que debamos saber?", notesPh: "Naviera preferida, ocasión especial, accesibilidad…", submit: "Pedir cotización del crucero", sending: "Enviando…", fine: "Al enviar, recibes un protocolo y la cotización verificada por correo. Precio final solo tras verificar disponibilidad; cierre con Michel's Travel.", doneTitle: "¡Pedido recibido!", doneA: "Tu protocolo es", doneB: "Nuestro equipo buscará las mejores opciones de crucero para tu perfil y enviará la cotización con precios verificados y fecha de validez a", doneC: "Ningún precio se promete antes de esa verificación — y no pagas nada ahora.", error: "No pudimos enviarlo ahora. Inténtalo de nuevo en unos instantes o háblanos por WhatsApp (862) 350-1161.", regions: { caribe: "Caribe", mediterraneo: "Mediterráneo", "europa-norte": "Europa del Norte", "america-do-sul": "América del Sur", alaska: "Alaska", outra: "Otra / aún no lo sé" }, cabins: { interna: "Interior", externa: "Exterior (ventana)", varanda: "Balcón", suite: "Suite", qualquer: "Cualquiera" }, budgets: { "ate-1000": "Hasta US$ 1.000 / persona", "1000-2000": "US$ 1.000–2.000 / persona", "2000-3500": "US$ 2.000–3.500 / persona", "3500-mais": "Más de US$ 3.500 / persona", aberto: "Abierto a sugerencias" } },
} as const;
type Lang = keyof typeof L;


// Ticket DMV (presidente 27/dez/2026): número grande, posição, painel
// "agora chamando", temporizador de segundos, cotação no mesmo ticket.
const TK = {
  pt: { your: "Seu ticket", now: "Agora chamando", wait: "Aguardando na fila", pos: "Sua posição", called: "Você foi chamado! Atendimento em andamento", timer: "Tempo de atendimento", quoted: "Cotação pronta", per: "por pessoa", total: "total", valid: "Validade", emailSent: "Cotação também enviada por e-mail.", emailPending: "E-mail a confirmar — sua cotação está aqui no ticket.", expired: "Ticket encerrado. Fale com a gente no WhatsApp (862) 350-1161.", keep: "Guarde esta tela aberta: ela atualiza sozinha a cada 5 segundos." },
  en: { your: "Your ticket", now: "Now calling", wait: "Waiting in line", pos: "Your position", called: "You have been called! Service in progress", timer: "Service time", quoted: "Quote ready", per: "per person", total: "total", valid: "Valid until", emailSent: "Quote also sent by email.", emailPending: "Email to be confirmed — your quote is here on the ticket.", expired: "Ticket closed. Reach us on WhatsApp (862) 350-1161.", keep: "Keep this screen open: it updates itself every 5 seconds." },
  es: { your: "Tu ticket", now: "Llamando ahora", wait: "Esperando en la fila", pos: "Tu posición", called: "¡Te llamaron! Atención en curso", timer: "Tiempo de atención", quoted: "Cotización lista", per: "por persona", total: "total", valid: "Validez", emailSent: "Cotización también enviada por correo.", emailPending: "Correo por confirmar — tu cotización está aquí en el ticket.", expired: "Ticket cerrado. Háblanos por WhatsApp (862) 350-1161.", keep: "Mantén esta pantalla abierta: se actualiza sola cada 5 segundos." },
} as const;

type TicketState = { protocol: string; status: string; position: number | null; nowCalling: string | null; calledAt: string | null; quotedAt: string | null; quote: any; emailStatus: string | null };

function CruiseTicket({ protocol, token, lang }: { protocol: string; token: string; lang: Lang }) {
  const k = TK[lang];
  const [ticket, setTicket] = useState<TicketState | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch(`/api/cruise-ticket/${encodeURIComponent(protocol)}?token=${encodeURIComponent(token)}`);
        if (r.ok && alive) setTicket(await r.json());
      } catch {}
    };
    load();
    const poll = setInterval(load, 5000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { alive = false; clearInterval(poll); clearInterval(tick); };
  }, [protocol, token]);
  const status = ticket?.status ?? "queued";
  const called = status === "called" || status === "in_service";
  const elapsed = ticket?.calledAt ? Math.max(0, Math.floor(((ticket.quotedAt ? new Date(ticket.quotedAt).getTime() : now) - new Date(ticket.calledAt).getTime()) / 1000)) : 0;
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");
  return (
    <div className="mt-6 text-left" aria-live="polite">
      <div className={`rounded-[5px] border-2 p-5 ${called ? "border-emerald-600 bg-emerald-50" : "border-slate-950 bg-slate-50"}`}>
        <p className="text-xs font-black uppercase tracking-widest text-slate-700">{k.your}</p>
        <p className="text-4xl sm:text-5xl font-display font-black tracking-tight text-slate-950 break-all">{protocol}</p>
        <p className="mt-3 text-lg font-bold text-slate-900">
          {k.now}: <span className="font-black">{ticket?.nowCalling ?? "—"}</span>
        </p>
        {status === "queued" && <p className="text-slate-800">{k.wait}{ticket?.position ? ` · ${k.pos}: ${ticket.position}` : ""}</p>}
        {called && <p className="text-emerald-800 font-black">{k.called}</p>}
        {(called || status === "quoted") && ticket?.calledAt && (
          <p className="mt-2 text-3xl font-black tabular-nums text-slate-950">{k.timer}: {mm}:{ss}</p>
        )}
        {status === "expired" && <p className="text-slate-800 font-semibold">{k.expired}</p>}
        <p className="mt-2 text-xs text-slate-600">{k.keep}</p>
      </div>
      {status === "quoted" && ticket?.quote?.tiers && (
        <div className="mt-4 rounded-[5px] border border-slate-300 bg-white p-5">
          <h4 className="text-xl font-display font-black text-slate-950 mb-3">{k.quoted}</h4>
          <ul className="space-y-3">
            {ticket.quote.tiers.map((tier: any, i: number) => (
              <li key={i} className="border-b border-slate-200 pb-3 last:border-0">
                <p className="font-black text-slate-950">{tier.name} — US$ {Number(tier.pricePerPerson).toFixed(2)} {k.per} · US$ {Number(tier.total).toFixed(2)} {k.total}</p>
                {tier.details && <p className="text-slate-700">{tier.details}</p>}
              </li>
            ))}
          </ul>
          {ticket.quote.validUntil && <p className="mt-2 text-slate-700">{k.valid}: {ticket.quote.validUntil}</p>}
          {ticket.quote.notes && <p className="text-slate-700">{ticket.quote.notes}</p>}
          <p className="mt-2 font-semibold text-slate-800">{ticket.emailStatus === "sent" ? k.emailSent : k.emailPending}</p>
        </div>
      )}
    </div>
  );
}

const REGIONS = ["caribe", "mediterraneo", "europa-norte", "america-do-sul", "alaska", "outra"] as const;

const CABINS = ["interna", "externa", "varanda", "suite", "qualquer"] as const;

const BUDGETS = ["ate-1000", "1000-2000", "2000-3500", "3500-mais", "aberto"] as const;

type FormState = {
  region: string;
  departurePort: string;
  month: string; // YYYY-MM (mês flexível) — data exata opcional abaixo
  exactDate: string;
  nights: string;
  adults: number;
  childrenAges: string; // idades separadas por vírgula, ex.: "7, 12"
  cabin: string;
  budget: string;
  name: string;
  email: string;
  phone: string;
  notes: string;
};

const initial: FormState = {
  region: "",
  departurePort: "",
  month: "",
  exactDate: "",
  nights: "",
  adults: 2,
  childrenAges: "",
  cabin: "",
  budget: "",
  name: "",
  email: "",
  phone: "",
  notes: "",
};

function OptionCards({
  options,
  value,
  onChange,
  name,
  labels,
}: {
  options: readonly string[];
  labels: Record<string, string>;
  value: string;
  onChange: (v: string) => void;
  name: string;
}) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="radiogroup" aria-label={name}>
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          role="radio"
          aria-checked={value === opt}
          onClick={() => onChange(opt)}
          className={`rounded-[5px] border px-3 py-3 text-sm font-semibold text-left transition-colors min-h-12 ${
            value === opt
              ? "bg-slate-950 text-white border-slate-950"
              : "bg-white text-slate-900 border-slate-300 hover:border-slate-950"
          }`}
        >
          {labels[opt] ?? opt}
        </button>
      ))}
    </div>
  );
}

export default function CruiseSearchForm() {
  const { language } = useI18n();
  const lang: Lang = language === "en" || language === "es" ? language : "pt";
  const t = L[lang];
  // Pré-preenche com o pedido vindo da MIA (link com parâmetros,
  // vigia 18/dez 18h): cliente não redigita região/mês/porto/pessoas.
  const [form, setForm] = useState<FormState>(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const region = q.get("region") ?? "";
      const adults = parseInt(q.get("adults") ?? "", 10);
      return {
        ...initial,
        region: (REGIONS as readonly string[]).includes(region) ? region : "",
        month: /^\d{4}-\d{2}$/.test(q.get("month") ?? "") ? q.get("month")! : "",
        exactDate: /^\d{4}-\d{2}-\d{2}$/.test(q.get("date") ?? "") ? q.get("date")! : "",
        departurePort: (q.get("port") ?? "").slice(0, 60),
        adults: Number.isFinite(adults) ? Math.max(1, Math.min(20, adults)) : initial.adults,
        childrenAges: (q.get("kids") ?? "").replace(/[^0-9,\s]/g, "").slice(0, 30),
      };
    } catch { return initial; }
  });
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [protocol, setProtocol] = useState<string>("");
  const [ticketToken, setTicketToken] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const valid =
    form.region !== "" &&
    (form.month !== "" || form.exactDate !== "") &&
    form.adults >= 1 &&
    form.name.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || status === "sending") return;
    setStatus("sending");
    setErrorMsg("");
    try {
      const res = await fetch("/api/cruise-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          childrenAges: form.childrenAges
            .split(/[,\s]+/)
            .map((s) => parseInt(s, 10))
            .filter((n) => Number.isFinite(n) && n >= 0 && n <= 17),
          language: lang,
          source: "site-cruzeiros",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.protocol) throw new Error(data?.error || "Falha ao enviar");
      setProtocol(data.protocol);
      setTicketToken(data.ticketToken ?? "");
      setStatus("done");
    } catch {
      setStatus("error");
      setErrorMsg(
        t.error
      );
    }
  }

  if (status === "done") {
    return (
      <Card className="bg-white text-slate-900 rounded-[5px]">
        <CardContent className="pt-8 pb-8 text-center">
          <CheckCircle2 className="h-12 w-12 mx-auto mb-4 text-emerald-600" />
          <h3 className="text-2xl font-display font-black tracking-tight mb-2">
            {t.doneTitle}
          </h3>
          <p className="text-slate-700 leading-relaxed max-w-xl mx-auto">
            {t.doneA} <strong>{protocol}</strong>. {t.doneB} <strong>{form.email}</strong>. {t.doneC}
          </p>
          {ticketToken && <CruiseTicket protocol={protocol} token={ticketToken} lang={lang} />}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="bg-white text-slate-900 rounded-[5px]">
      <CardContent className="pt-6 pb-6">
        <h2 className="text-2xl md:text-3xl font-display font-black tracking-tight mb-1 flex items-center gap-2">
          <Ship className="h-7 w-7 text-amber-600 shrink-0" /> {t.title}
        </h2>
        <p className="text-slate-700 leading-relaxed mb-6">
          {t.intro}
        </p>

        <form onSubmit={submit} className="space-y-6">
          <div>
            <Label className="text-base font-bold mb-2 block">{t.region}</Label>
            <OptionCards name={t.region} options={REGIONS} labels={t.regions} value={form.region} onChange={(v) => set("region", v)} />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="crz-month" className="text-base font-bold mb-2 block">{t.month}</Label>
              <Input id="crz-month" type="month" value={form.month} onChange={(e) => set("month", e.target.value)} className="rounded-[5px] min-h-12" />
            </div>
            <div>
              <Label htmlFor="crz-date" className="text-base font-bold mb-2 block">{t.exactDate}</Label>
              <LocalizedDateInput id="crz-date" value={form.exactDate} onChange={(v) => set("exactDate", v)} className="block w-full rounded-[5px] border border-slate-300 bg-white px-3 min-h-12 text-base font-semibold text-slate-900" />
            </div>
            <div>
              <Label htmlFor="crz-port" className="text-base font-bold mb-2 block">{t.port}</Label>
              <Input id="crz-port" placeholder={t.portPh} value={form.departurePort} onChange={(e) => set("departurePort", e.target.value)} className="rounded-[5px] min-h-12" />
            </div>
            <div>
              <Label htmlFor="crz-nights" className="text-base font-bold mb-2 block">{t.nights}</Label>
              <Input id="crz-nights" placeholder="Ex.: 7" inputMode="numeric" value={form.nights} onChange={(e) => set("nights", e.target.value.replace(/\D/g, ""))} className="rounded-[5px] min-h-12" />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="crz-adults" className="text-base font-bold mb-2 block">{t.adults}</Label>
              <Input id="crz-adults" type="number" min={1} max={20} value={form.adults}
                onChange={(e) => set("adults", Math.max(1, Math.min(20, parseInt(e.target.value || "1", 10))))}
                className="rounded-[5px] min-h-12" />
            </div>
            <div>
              <Label htmlFor="crz-kids" className="text-base font-bold mb-2 block">{t.kids}</Label>
              <Input id="crz-kids" placeholder={t.kidsPh} value={form.childrenAges}
                onChange={(e) => set("childrenAges", e.target.value)} className="rounded-[5px] min-h-12" />
            </div>
          </div>

          <div>
            <Label className="text-base font-bold mb-2 block">{t.cabin}</Label>
            <OptionCards name={t.cabin} options={CABINS} labels={t.cabins} value={form.cabin} onChange={(v) => set("cabin", v)} />
          </div>

          <div>
            <Label className="text-base font-bold mb-2 block">{t.budget}</Label>
            <OptionCards name={t.budget} options={BUDGETS} labels={t.budgets} value={form.budget} onChange={(v) => set("budget", v)} />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="crz-name" className="text-base font-bold mb-2 block">{t.name}</Label>
              <Input id="crz-name" autoComplete="name" value={form.name} onChange={(e) => set("name", e.target.value)} className="rounded-[5px] min-h-12" />
            </div>
            <div>
              <Label htmlFor="crz-email" className="text-base font-bold mb-2 block">{t.email}</Label>
              <Input id="crz-email" type="email" autoComplete="email" value={form.email} onChange={(e) => set("email", e.target.value)} className="rounded-[5px] min-h-12" />
            </div>
            <div>
              <Label htmlFor="crz-phone" className="text-base font-bold mb-2 block">{t.phone}</Label>
              <Input id="crz-phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} className="rounded-[5px] min-h-12" />
            </div>
          </div>

          <div>
            <Label htmlFor="crz-notes" className="text-base font-bold mb-2 block">{t.notes}</Label>
            <Input id="crz-notes" placeholder={t.notesPh} value={form.notes}
              onChange={(e) => set("notes", e.target.value)} className="rounded-[5px] min-h-12" />
          </div>

          {status === "error" && (
            <p role="alert" className="text-red-700 font-semibold">{errorMsg}</p>
          )}

          <Button
            type="submit"
            disabled={!valid || status === "sending"}
            className="w-full sm:w-auto rounded-[5px] bg-amber-500 text-black px-10 py-6 text-sm font-black uppercase tracking-widest hover:bg-amber-600 disabled:opacity-50"
          >
            {status === "sending" ? t.sending : t.submit}
          </Button>
          <p className="text-xs text-slate-600">
            {t.fine}
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
