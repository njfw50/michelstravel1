import { Check } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Jornada única (Lote 2, 21/dez/2026): progresso visível ponta a
// ponta — o cliente sempre sabe onde está e o que falta.
export function JourneyProgress({ current, senior = false }: { current: number; senior?: boolean }) {
  const { t } = useI18n();
  const steps = [1, 2, 3, 4, 5, 6, 7];
  return (
    <nav aria-label={t("journey.progress")} data-testid="journey-progress"
      className="rounded-[5px] border border-white/10 bg-[#0a1f4d]/80 px-4 py-3 backdrop-blur">
      <div className="mb-2 flex items-center justify-between">
        <span className={cn("font-black uppercase tracking-widest text-amber-300", senior ? "text-sm" : "text-[10px]")}>
          {t("journey.progress")}
        </span>
        <span className={cn("font-bold text-slate-300", senior ? "text-base" : "text-xs")}>
          {t("journey.step_of", { current, total: steps.length })}
        </span>
      </div>
      <ol className="flex items-start gap-1">
        {steps.map((s, i) => (
          <li key={s} className="flex min-w-0 flex-1 flex-col items-center last:flex-none">
            <div className="flex w-full items-center">
              <span className={cn("h-1 flex-1 rounded-[5px]", i === 0 ? "opacity-0" : s <= current ? "bg-amber-400" : "bg-white/15")} />
              <span aria-current={s === current ? "step" : undefined}
                className={cn("flex shrink-0 items-center justify-center rounded-full border-2 font-black",
                  senior ? "h-11 w-11 text-lg" : "h-7 w-7 text-xs",
                  s < current ? "border-amber-400 bg-amber-400 text-[#0a1f4d]"
                    : s === current ? "border-amber-300 bg-[#123a8f] text-white shadow-[0_0_0_4px_rgba(251,191,36,0.25)]"
                    : "border-white/25 bg-white/5 text-slate-400")}>
                {s < current ? <Check className={senior ? "h-6 w-6" : "h-4 w-4"} /> : s}
              </span>
              <span className={cn("h-1 flex-1 rounded-[5px]", i === steps.length - 1 ? "opacity-0" : s < current ? "bg-amber-400" : "bg-white/15")} />
            </div>
            {/* Rótulo com respiro real (vigia 21/dez 20:03:
                "PassageiroPagamentoConfirmaçãoBilhete" grudado) —
                gap entre passos, padding lateral, quebra permitida
                e espaço textual entre rótulos vizinhos. */}
            <span className={cn("mt-1 max-w-full break-words px-0.5 text-center font-bold leading-tight tracking-normal [overflow-wrap:anywhere]",
              senior ? "text-sm" : "hidden text-[9px] min-[420px]:block sm:text-[10px]",
              s === current ? "text-white" : "text-slate-300")}>
              {t(`journey.step_${s}`)}
            </span>{" "}
          </li>
        ))}
      </ol>
    </nav>
  );
}
