import { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import MichelChat from "@/components/MichelChat";
import { useI18n } from "@/lib/i18n";

/* MIA no mesmo lugar, jornada inteira (ordem do presidente
   21/dez/2026 01:50): âncora fixa logo abaixo do cabeçalho, no
   mesmo ponto em todos os passos e páginas. Ao clicar, ela
   carrega pra baixo a partir da âncora e ocupa a viewport toda —
   sem pular de posição, sem abrir em outro canto, sem branco
   sobrando. Fechar volta pra mesma tela, no mesmo estado (a
   página embaixo nunca desmonta). Qualquer botão MIA do site
   (cabeçalho, barra inferior, faixa da jornada, bilhete) chama
   openMia() e cai neste mesmo lugar.

   Correção 21/dez/2026 09:54 (foto do presidente, Destinos no
   celular): onde já existe a barra inferior com MIA no centro,
   a pílula do topo duplica e a faixa reservada vira espaço
   vago — no celular ela sai dessas telas (anchorOnMobile=false,
   decidido no App por rota) e a MIA continua na barra inferior.
   No computador a âncora fica no mesmo lugar de sempre, e nas
   telas sem barra inferior (bilhete, recibo, sênior, checkout)
   ela continua também no celular. */

export function openMia() {
  window.dispatchEvent(new CustomEvent("mt:open-mia"));
}

export function MiaDock({ anchorOnMobile = true }: { anchorOnMobile?: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("mt:open-mia", onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mt:open-mia", onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open ]);

  return (
    <>
      {/* Âncora única: mesmo lugar em todos os passos. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-label={t("journey.mia_open")}
        data-testid="button-mia-anchor"
        className={`${anchorOnMobile ? "flex" : "hidden md:flex"} fixed right-3 top-[calc(74px+env(safe-area-inset-top,0px))] z-[80] min-h-12 print:hidden items-center gap-2 rounded-[5px] border border-amber-300/50 bg-[#0a1f4d]/95 px-4 py-2.5 text-sm font-black uppercase tracking-widest text-white shadow-[0_12px_32px_rgba(2,6,23,0.55)] backdrop-blur transition hover:bg-[#123a8f] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 md:right-5 md:top-[86px]`}
      >
        <Sparkles className="h-5 w-5 text-amber-300" aria-hidden />
        MIA
      </button>

      {/* Painel: nasce na âncora e carrega pra baixo até a
          viewport toda (clip-path a partir do canto da âncora). */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="MIA — Michel's Intelligent Assistant"
        data-testid="mia-dock-panel"
        aria-hidden={!open}
        className="mt-journey fixed inset-0 z-[90] flex flex-col print:hidden"
        style={{
          clipPath: open
            ? "inset(0 0 0 0 round 0px)"
            : "inset(74px 12px calc(100dvh - 122px) calc(100vw - 128px) round 5px)",
          opacity: open ? 1 : 0,
          pointerEvents: open ? "auto" : "none",
          transition: "clip-path 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
        }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 pb-3 pt-[calc(12px+env(safe-area-inset-top,0px))] sm:px-6">
          <div className="flex items-center gap-3">
            <img src="/logo-3d-2027.png" alt="Michel's Travel" className="h-14 w-14 object-contain" />
            <div>
              <p className="font-display text-lg font-black leading-tight text-white">
                MIA <span className="text-amber-300">·</span> Michel's Travel
              </p>
              <p className="text-xs font-bold uppercase tracking-widest text-slate-300">{t("journey.mia_here")}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t("journey.mia_close")}
            data-testid="button-mia-close"
            className="flex min-h-12 min-w-12 items-center justify-center rounded-[5px] border border-white/15 bg-white/5 text-white transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <X className="h-6 w-6" aria-hidden />
          </button>
        </div>
        <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col px-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3 sm:px-6">
          {open && <MichelChat embedded fill />}
        </div>
      </div>
    </>
  );
}
