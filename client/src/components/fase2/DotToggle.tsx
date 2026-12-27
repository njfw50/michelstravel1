/* ────────────────────────────────────────────────────────────────────
   DotToggle — liga/desliga do dot de um setor (Fase 2).
   Quando desligado, o dot some e o atendimento humano assume
   (WhatsApp). Estado: sessão do navegador p/ visitante; o estado
   "desligado pelo presidente" é só visual nesta v1 — o controle
   persistente por setor vive no painel (preview).
   ──────────────────────────────────────────────────────────────────── */
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type DotSector = "home" | "destinos" | "cruzeiros" | "universal" | "vendas";

interface DotToggleProps {
  sector: DotSector;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  className?: string;
}

export function DotToggle({ sector, enabled, onChange, className }: DotToggleProps) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={`${t("fase2.dot.toggle_on")} / ${t("fase2.dot.toggle_off")} — ${t(`fase2.sector.${sector}`)}`}
      onClick={() => onChange(!enabled)}
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-widest transition-colors",
        enabled
          ? "border-emerald-600/30 bg-emerald-50 text-emerald-800"
          : "border-[#101E42]/15 bg-white text-[#6B7594]",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "relative h-4 w-7 shrink-0 rounded-full transition-colors",
          enabled ? "bg-emerald-600" : "bg-slate-300",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all",
            enabled ? "left-3.5" : "left-0.5",
          )}
        />
      </span>
      {enabled ? t("fase2.dot.toggle_on") : t("fase2.dot.toggle_off")}
    </button>
  );
}
