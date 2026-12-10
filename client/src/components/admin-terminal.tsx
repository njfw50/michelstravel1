import type { ReactNode } from "react";
import { AlertTriangle, Bot, Loader2, RefreshCw, User } from "lucide-react";

/**
 * Shared terminal language for every Michel's Travel control-panel section
 * (same complexity as the Espaço de Vendas reform, 2026-12-09).
 * Tokens: navy panels, coral #FA5F52 on navy only (never on royal #3D4EAB),
 * 5px radius, tabular numbers, AA contrast.
 * Truth rule: a value is computed from a real API response or rendered
 * "indisponível / confirmar" — never invented.
 */

export const CORAL = "#FA5F52";

export type OwnerKind = "michel" | "ai" | "confirmar";

export function OwnerDot({ owner, label }: { owner: OwnerKind; label?: string }) {
  const conf =
    owner === "michel"
      ? { text: label || "Michel · humano", cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300", Icon: User }
      : owner === "ai"
        ? { text: label || "Dot de IA · copiloto", cls: "border-white/15 bg-white/5 text-slate-200", Icon: Bot }
        : { text: label || "Responsável: confirmar", cls: "border-amber-500/40 bg-amber-500/10 text-amber-300", Icon: AlertTriangle };
  const { Icon } = conf;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${conf.cls}`}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: owner === "ai" ? CORAL : undefined, backgroundColor: owner === "ai" ? CORAL : undefined }} />
      <Icon className="h-3 w-3" aria-hidden />
      {conf.text}
    </span>
  );
}

export function TerminalSection({
  title,
  subtitle,
  owner,
  actions,
  children,
  testId,
}: {
  title: string;
  subtitle?: string;
  owner?: OwnerKind;
  actions?: ReactNode;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <section data-testid={testId} className="overflow-hidden rounded-[5px] border border-white/10 bg-slate-900/60">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-black uppercase tracking-widest text-white">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-[11px] font-medium text-slate-400">{subtitle}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {owner ? <OwnerDot owner={owner} /> : null}
          {actions}
        </div>
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function KpiStrip({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{children}</div>;
}

export function Kpi({
  label,
  value,
  sub,
  tone = "default",
  testId,
}: {
  label: string;
  /** null/undefined renders the honest "indisponível" state. */
  value: ReactNode;
  sub?: string;
  tone?: "default" | "risk" | "good" | "coral";
  testId?: string;
}) {
  const toneCls =
    tone === "risk" ? "text-rose-300" : tone === "good" ? "text-emerald-300" : tone === "coral" ? "" : "text-white";
  return (
    <div data-testid={testId} className="min-w-0 rounded-[5px] border border-white/10 bg-slate-950/60 px-3 py-2.5">
      <p className="truncate text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">{label}</p>
      <p
        className={`mt-1 truncate text-xl font-black tabular-nums tracking-tight ${toneCls}`}
        style={tone === "coral" ? { color: CORAL } : undefined}
      >
        {value === null || value === undefined || value === "" ? (
          <span className="text-sm font-bold uppercase tracking-widest text-slate-500">indisponível</span>
        ) : (
          value
        )}
      </p>
      {sub ? <p className="mt-0.5 truncate text-[10px] font-semibold uppercase tracking-widest text-slate-500">{sub}</p> : null}
    </div>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-[5px] border border-white/10 bg-slate-950/60 p-2 sm:flex-row sm:flex-wrap sm:items-center">
      {children}
    </div>
  );
}

export function FilterChip({
  active,
  onClick,
  children,
  count,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-9 items-center gap-1.5 rounded-[5px] border px-3 text-[11px] font-black uppercase tracking-widest transition-colors ${
        active
          ? "border-transparent text-white"
          : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
      }`}
      style={active ? { backgroundColor: "#1E3A5F", boxShadow: `inset 0 -2px 0 ${CORAL}` } : undefined}
    >
      {children}
      {typeof count === "number" ? <span className="tabular-nums opacity-80">{count}</span> : null}
    </button>
  );
}

export function SortSelect({
  value,
  onChange,
  options,
  label = "Ordenar",
}: {
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  label?: string;
}) {
  return (
    <label className="inline-flex min-w-0 max-w-full items-center gap-2 text-[11px] font-black uppercase tracking-widest text-slate-400">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-9 min-w-0 max-w-full flex-1 rounded-[5px] border border-white/10 bg-slate-900 px-2 text-xs font-bold normal-case tracking-normal text-white"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function StatePanel({
  kind,
  title,
  detail,
  onRetry,
}: {
  kind: "loading" | "empty" | "error" | "unavailable";
  title: string;
  detail?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={`flex flex-col items-center gap-2 rounded-[5px] border border-dashed px-4 py-8 text-center ${
        kind === "error" ? "border-rose-500/40 bg-rose-500/5" : "border-white/15 bg-white/[0.02]"
      }`}
    >
      {kind === "loading" ? (
        <Loader2 className="h-5 w-5 animate-spin text-slate-300" aria-hidden />
      ) : kind === "error" || kind === "unavailable" ? (
        <AlertTriangle className="h-5 w-5" style={{ color: CORAL }} aria-hidden />
      ) : null}
      <p className="text-xs font-black uppercase tracking-widest text-slate-200">{title}</p>
      {detail ? <p className="max-w-md text-xs font-medium text-slate-400">{detail}</p> : null}
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex min-h-9 items-center gap-2 rounded-[5px] border border-white/15 bg-white/5 px-3 text-[11px] font-black uppercase tracking-widest text-white hover:bg-white/10"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Tentar de novo
        </button>
      ) : null}
    </div>
  );
}

export function ActivityLog({
  entries,
}: {
  entries: Array<{ at?: string | null; text: string }>;
}) {
  if (!entries.length) {
    return <p className="text-xs font-medium text-slate-500">Sem atividade registrada — indisponível nesta fonte.</p>;
  }
  return (
    <ol className="space-y-1.5">
      {entries.map((e, i) => (
        <li key={i} className="flex items-baseline gap-2 text-xs text-slate-300">
          <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
            {e.at ? new Date(e.at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "confirmar"}
          </span>
          <span className="min-w-0">{e.text}</span>
        </li>
      ))}
    </ol>
  );
}
