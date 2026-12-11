/* ────────────────────────────────────────────────────────────────────
   FormErrorBalloon — balão de erro de formulário (Fase 2, §6).
   Aponta o campo com erro sem interromper o preenchimento: não é
   modal, não bloqueia, não rouba o foco. Um balão por vez, no
   primeiro campo com erro. Documento primeiro: internacional →
   passaporte; doméstico EUA → licença; Brasil → identidade/CPF.
   Só documentos oficiais aceitos em aeroportos (TSA / autoridades
   internacionais) — nenhum outro.
   ──────────────────────────────────────────────────────────────────── */
import { AlertCircle, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type TripScope = "international" | "domestic-us" | "domestic-br";
export type BalloonKind = "required" | "name-mismatch" | "number-mismatch" | "document";

interface FormErrorBalloonProps {
  /** Texto do campo apontado, ex. "Nome do passageiro". */
  fieldLabel: string;
  kind: BalloonKind;
  tripScope: TripScope;
  /** Fecha o balão (não corrige o erro — só dispensa a dica). */
  onDismiss: () => void;
  className?: string;
}

const DOCUMENT_KEY: Record<TripScope, string> = {
  international: "fase2.balloon.document_intl",
  "domestic-us": "fase2.balloon.document_us",
  "domestic-br": "fase2.balloon.document_br",
};

const KIND_KEY: Record<BalloonKind, string> = {
  required: "fase2.balloon.required",
  "name-mismatch": "fase2.balloon.name_mismatch",
  "number-mismatch": "fase2.balloon.number_mismatch",
  document: "fase2.balloon.document_only",
};

export function FormErrorBalloon({ fieldLabel, kind, tripScope, onDismiss, className }: FormErrorBalloonProps) {
  const { t } = useI18n();
  return (
    <div
      role="alert"
      aria-live="polite"
      className={cn(
        "relative w-full max-w-md rounded-2xl border border-amber-300 bg-amber-50 p-4 text-left shadow-[0_12px_32px_rgba(15,23,42,0.12)]",
        className,
      )}
    >
      {/* Seta apontando p/ cima (o campo fica acima do balão). */}
      <span
        aria-hidden
        className="absolute -top-[7px] left-6 h-3.5 w-3.5 rotate-45 border-l border-t border-amber-300 bg-amber-50"
      />
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-extrabold leading-snug text-amber-900">
            {t("fase2.balloon.title")} — {fieldLabel}
          </p>
          <p className="mt-1 text-[13px] font-medium leading-relaxed text-amber-900/90">
            {t(KIND_KEY[kind])}
          </p>
          <p className="mt-2 text-[13px] font-medium leading-relaxed text-amber-900/90">
            {t(DOCUMENT_KEY[tripScope])}
          </p>
          <p className="mt-1 text-[12px] font-medium leading-relaxed text-amber-800/80">
            {t("fase2.balloon.document_only")}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t("fase2.balloon.close")}
          className="shrink-0 rounded-full p-1 text-amber-800 transition-colors hover:bg-amber-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
