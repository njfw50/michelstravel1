import { Sparkles } from "lucide-react";
import { JourneyProgress } from "@/components/JourneyProgress";
import { openMia } from "@/components/MiaDock";
import { useI18n } from "@/lib/i18n";

/* Cabeçalho único de cada passo da jornada (estilo único,
   21/dez/2026): progresso Entrada→Bilhete + faixa da MIA dentro
   do fluxo, sempre no mesmo lugar, sempre com a mesma cara.
   Tocar na MIA abre a âncora única (MiaDock) — ela carrega pra
   baixo na viewport toda e fechar volta pra este mesmo passo. */
export function JourneyHeader({
  step,
  senior = false,
  miaKey,
}: {
  step?: number;
  senior?: boolean;
  miaKey?: string;
}) {
  const { t } = useI18n();
  const text = miaKey ? t(miaKey) : step ? t(`journey.mia_${step}`) : "";
  return (
    <div className="space-y-3" data-testid="journey-header">
      {step ? <JourneyProgress current={step} senior={senior} /> : null}
      {text ? (
        <button
          type="button"
          onClick={openMia}
          data-testid="mia-journey-strip"
          className="flex w-full items-start gap-3 rounded-[5px] border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-left transition hover:bg-amber-400/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-400 font-black text-[#0a1f4d]">
            <Sparkles className="h-5 w-5" aria-hidden />
          </span>
          <span className={senior ? "text-lg font-semibold leading-relaxed text-white" : "text-sm font-semibold leading-relaxed text-white"}>
            <span className="font-black uppercase tracking-widest text-amber-300">MIA · </span>
            {text}
          </span>
        </button>
      ) : null}
    </div>
  );
}
