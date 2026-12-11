/* ────────────────────────────────────────────────────────────────────
   SectorDotBox — caixa de conversa do dot de um setor (Fase 2, §5).
   SUGGEST-ONLY: o dot sugere destino/datas e preenche o formulário
   da página por evento ("fase2:dot-suggestion"); o CLIENTE confirma
   (o formulário só busca quando ele aperta Buscar). O dot nunca
   busca, reserva, emite ou cobra sozinho — não existe caminho de
   código daqui p/ /api/book, /api/checkout ou Stripe.
   Sugestões sem fonte de preço respondem "a confirmar" + WhatsApp.
   Memória: só a sessão do navegador (estado local React).
   ──────────────────────────────────────────────────────────────────── */
import { useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { DotSector } from "./DotToggle";

export interface DotSuggestion {
  sector: DotSector;
  origin: string;
  destination: string;
  destinationLabel: string;
}

export const FASE2_DOT_SUGGESTION_EVENT = "fase2:dot-suggestion";

/* Destinos com foto verificada no repo (Home.tsx:getDestinationImage)
   e origem fixa da agência (EWR/Newark). Sem data inventada: o dot
   sugere SÓ o destino; a data o cliente escolhe no formulário. */
const HOME_SUGGESTIONS: Array<{ code: string; label: string }> = [
  { code: "GIG", label: "Rio de Janeiro" },
  { code: "GRU", label: "São Paulo" },
  { code: "MCO", label: "Orlando" },
  { code: "LIS", label: "Lisboa" },
];

const GREETING_KEY: Record<DotSector, string> = {
  home: "fase2.dot.greeting_home",
  destinos: "fase2.dot.greeting_destinos",
  cruzeiros: "fase2.dot.greeting_cruzeiros",
  universal: "fase2.dot.greeting_universal",
  vendas: "fase2.dot.greeting_home",
};

interface SectorDotBoxProps {
  sector: DotSector;
  className?: string;
}

export function SectorDotBox({ sector, className }: SectorDotBoxProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Array<{ from: "dot" | "user"; text: string }>>([
    { from: "dot", text: t(GREETING_KEY[sector]) },
  ]);
  const [pending, setPending] = useState<DotSuggestion | null>(null);

  const suggestions = sector === "home" ? HOME_SUGGESTIONS : [];

  const applySuggestion = (s: DotSuggestion) => {
    /* Sugestão → formulário (evento); a busca só acontece quando o
       cliente aperta Buscar no formulário. */
    window.dispatchEvent(new CustomEvent<DotSuggestion>(FASE2_DOT_SUGGESTION_EVENT, { detail: s }));
    setMessages((m) => [...m, { from: "dot", text: t("fase2.dot.suggest_fill") }]);
    setPending(null);
    document.querySelector<HTMLElement>("[data-fase2-search-form]")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const pickSuggestion = (code: string, label: string) => {
    const s: DotSuggestion = { sector, origin: "EWR", destination: code, destinationLabel: label };
    setMessages((m) => [...m, { from: "user", text: label }, { from: "dot", text: t("fase2.dot.suggest_dates") }]);
    setPending(s);
  };

  const sendFreeText = () => {
    const text = input.trim();
    if (!text) return;
    setInput("");
    /* v1 sem LLM: texto livre vira pedido de confirmação humana —
       o dot não inventa resposta. */
    setMessages((m) => [
      ...m,
      { from: "user", text },
      { from: "dot", text: t("fase2.dot.human") },
    ]);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t(GREETING_KEY[sector])}
        className={cn(
          "inline-flex h-12 items-center gap-2 rounded-2xl bg-[#0B1B3A] px-5 text-[12px] font-extrabold uppercase tracking-widest text-white transition-transform hover:scale-105 active:scale-95",
          className,
        )}
      >
        <MessageCircle className="h-4 w-4" />
        {/* F4 (revisão Léo 11/dez): a pílula NÃO pode repetir o rótulo
            do toggle ("Assistente ligado") — ela ABRE o chat. */}
        {t("fase2.dot.open_chat")}
      </button>
    );
  }

  return (
    <div
      className={cn(
        "w-full max-w-md rounded-[24px] border border-[#101E42]/10 bg-white shadow-[0_16px_36px_rgba(15,23,42,0.10)]",
        className,
      )}
    >
      <div className="flex items-center justify-between border-b border-[#101E42]/10 px-4 py-3">
        <p className="text-[12px] font-extrabold uppercase tracking-widest text-[#101E42]">
          {t("fase2.dot.assistant")} — {t(`fase2.sector.${sector}`)}
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={t("fase2.balloon.close")}
          className="rounded-full p-1 text-[#6B7594] transition-colors hover:bg-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="max-h-64 space-y-3 overflow-y-auto px-4 py-4">
        {messages.map((m, i) => (
          <p
            key={i}
            className={cn(
              "w-fit max-w-[90%] rounded-2xl px-3 py-2 text-[13px] font-medium leading-relaxed",
              m.from === "dot" ? "bg-[#FBF7EF] text-[#101E42]" : "ml-auto bg-[#0B1B3A] text-white",
            )}
          >
            {m.text}
          </p>
        ))}
        {pending && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => applySuggestion(pending)}
              className="h-11 rounded-2xl bg-[#FA5F52] px-4 text-[12px] font-extrabold uppercase tracking-widest text-white transition-transform hover:scale-105 active:scale-95"
            >
              {t("fase2.dot.confirm_button")}
            </button>
            <button
              type="button"
              onClick={() => setPending(null)}
              className="h-11 rounded-2xl border border-[#101E42]/15 bg-white px-4 text-[12px] font-extrabold uppercase tracking-widest text-[#101E42]"
            >
              {t("fase2.dot.change_button")}
            </button>
          </div>
        )}
      </div>

      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-[#101E42]/10 px-4 py-3">
          {suggestions.map((s) => (
            <button
              key={s.code}
              type="button"
              onClick={() => pickSuggestion(s.code, s.label)}
              className="rounded-full border border-[#101E42]/15 bg-white px-3 py-1.5 text-[12px] font-bold text-[#101E42] transition-colors hover:border-[#E8B65D]"
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 border-t border-[#101E42]/10 px-3 py-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") sendFreeText();
          }}
          placeholder={t("fase2.dot.input_placeholder")}
          aria-label={t("fase2.dot.input_placeholder")}
          className="h-11 min-w-0 flex-1 rounded-2xl border border-[#101E42]/15 bg-white px-3 text-[14px] font-medium text-[#101E42] outline-none placeholder:text-[#6B7594] focus:border-[#E8B65D]"
        />
        <button
          type="button"
          onClick={sendFreeText}
          aria-label={t("fase2.dot.input_placeholder")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0B1B3A] text-white transition-transform hover:scale-105 active:scale-95"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
