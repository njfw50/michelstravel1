/* Data no formato do idioma (vigia 21/dez/2026 10:03): o input
   nativo type=date segue o locale do navegador e mostra mm/dd/yyyy
   para cliente PT. Aqui a exibição é dd/mm/yyyy em PT/ES e
   mm/dd/yyyy em EN, com máscara de digitação e calendário nativo
   pelo botão — o valor guardado continua ISO (yyyy-mm-dd). */
import { useEffect, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface Props {
  value: string; // ISO yyyy-mm-dd ou ""
  onChange: (iso: string) => void;
  className?: string;
  required?: boolean;
  min?: string;
  id?: string;
  "aria-label"?: string;
  "data-testid"?: string;
}

function isoToDisplay(iso: string, en: boolean): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return "";
  return en ? `${m[2]}/${m[3]}/${m[1]}` : `${m[3]}/${m[2]}/${m[1]}`;
}

function displayToIso(text: string, en: boolean): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [a, b, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const day = en ? b : a;
  const month = en ? a : b;
  const d = new Date(y, month - 1, day);
  if (d.getFullYear() !== y || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function mask(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function LocalizedDateInput({ value, onChange, className, required, min, id, ...rest }: Props) {
  const { language } = useI18n();
  const en = language === "en";
  const [text, setText] = useState(() => isoToDisplay(value, en));
  const nativeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setText(isoToDisplay(value, en));
  }, [value, en]);

  return (
    <span className="relative block">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={en ? "mm/dd/yyyy" : "dd/mm/aaaa"}
        aria-label={rest["aria-label"]}
        data-testid={rest["data-testid"]}
        required={required}
        className={`${className || ""} pr-10`}
        value={text}
        onChange={(e) => {
          const masked = mask(e.target.value);
          setText(masked);
          if (!masked) onChange("");
          else {
            const iso = displayToIso(masked, en);
            if (iso) onChange(iso);
          }
        }}
        onBlur={() => setText(isoToDisplay(value, en))}
      />
      <button
        type="button"
        aria-label={en ? "Open calendar" : language === "es" ? "Abrir calendario" : "Abrir calendário"}
        className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[5px] text-current opacity-70 hover:opacity-100"
        onClick={() => {
          const el = nativeRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
          try {
            el?.showPicker?.();
          } catch {
            el?.focus();
            el?.click();
          }
        }}
      >
        <CalendarDays className="h-4 w-4" aria-hidden />
      </button>
      <input
        ref={nativeRef}
        type="date"
        value={value || ""}
        min={min}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-px w-px opacity-0"
        onChange={(e) => onChange(e.target.value)}
      />
    </span>
  );
}
