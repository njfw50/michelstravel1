/* ────────────────────────────────────────────────────────────────────
   PackageCard — dense terminal row (Phase 1 site reform, 2026-12-09,
   preview only). Sector 5 (Packages) presentation v0.1.
   Senior harmony: compact, comparable, every space used; navy panel,
   coral on navy only, 5px radius, tabular numbers, AA contrast.
   Fail-closed price rule unchanged: fresh (≤2 days, lib/packages)
   shows the verified total + verified-on date/source; stale hides
   the amount behind "Preço a reconfirmar". Fields the data does not
   carry (baggage, change/refund, transfers, meals) render
   "confirmar" in the detail — never invented.
   ──────────────────────────────────────────────────────────────────── */
import { useState } from "react";
import { ArrowRight, BadgeCheck, BedDouble, CalendarDays, ChevronDown, Plane, RefreshCw, Star } from "lucide-react";
import { Link } from "wouter";
import { useI18n } from "@/lib/i18n";
import {
  formatPackageDates,
  formatPackageAlternativePrice,
  formatPackagePrice,
  formatVerifiedDate,
  buildPackageWhatsAppHref,
  getPackageImage,
  hasNamedHotel,
  isPriceFresh,
  type TravelPackage,
} from "@/lib/packages";
import { TERM_COPY, termLang } from "@/components/search-terminal";

const DETAIL_COPY = {
  pt: {
    details: "Detalhes",
    hide: "Fechar",
    compare: "Comparar",
    includes: "Inclui (verificado)",
    confirmRows: [
      ["Bagagem", "confirmar"],
      ["Alteração / reembolso", "confirmar"],
      ["Traslados", "confirmar"],
      ["Refeições", "confirmar"],
    ] as Array<[string, string]>,
    source: "Verificação",
    travelers: (n: number) => `${n} pessoas`,
    altCheckedBag: "com mala despachada",
    altDirectReturn: "com volta direta",
    carryOn: "só bagagem de mão",
    chooseOnline: "Pedir voo + hotel (atendimento assistido)",
    reconfirmOnline: "Reconfirmar voo + hotel (atendimento assistido)",
    flightOnly: "Ver só os voos (sem hotel)",
    togetherNote: "Pedido assistido: voo + hotel indicado, num pedido só pelo WhatsApp. O fechamento é com a Michel's Travel — nada é cobrado agora.",
  },
  en: {
    details: "Details",
    hide: "Close",
    compare: "Compare",
    includes: "Includes (verified)",
    confirmRows: [
      ["Baggage", "to confirm"],
      ["Change / refund", "to confirm"],
      ["Transfers", "to confirm"],
      ["Meals", "to confirm"],
    ] as Array<[string, string]>,
    source: "Verification",
    travelers: (n: number) => `${n} travelers`,
    altCheckedBag: "with checked bag",
    altDirectReturn: "with direct return",
    carryOn: "carry-on only",
    chooseOnline: "Request flight + hotel (assisted service)",
    reconfirmOnline: "Reconfirm flight + hotel (assisted service)",
    flightOnly: "See flights only (no hotel)",
    togetherNote: "Assisted request: flight + the hotel shown, in one WhatsApp request. Closing is with Michel's Travel — nothing is charged now.",
  },
  es: {
    details: "Detalles",
    hide: "Cerrar",
    compare: "Comparar",
    includes: "Incluye (verificado)",
    confirmRows: [
      ["Equipaje", "a confirmar"],
      ["Cambio / reembolso", "a confirmar"],
      ["Traslados", "a confirmar"],
      ["Comidas", "a confirmar"],
    ] as Array<[string, string]>,
    source: "Verificación",
    travelers: (n: number) => `${n} personas`,
    altCheckedBag: "con equipaje facturado",
    altDirectReturn: "con regreso directo",
    carryOn: "solo equipaje de mano",
    chooseOnline: "Pedir vuelo + hotel (atención asistida)",
    reconfirmOnline: "Reconfirmar vuelo + hotel (atención asistida)",
    flightOnly: "Ver solo los vuelos (sin hotel)",
    togetherNote: "Pedido asistido: vuelo + hotel indicado, en un solo pedido por WhatsApp. El cierre es con Michel's Travel — no se cobra nada ahora.",
  },
} as const;

/** Online-flow entry for a package: flight search for its route,
 *  dates and travelers (Newark origin, as packaged). */
export function packageSearchHref(pkg: TravelPackage): string {
  const searchParams = new URLSearchParams({
    origin: "EWR",
    destination: pkg.destinationCode,
    date: pkg.dates.start,
    returnDate: pkg.dates.end,
    passengers: String(pkg.travelers),
    adults: String(pkg.travelers),
    tripType: "round-trip",
  });
  return `/search?${searchParams.toString()}`;
}

export function PackageCard({
  pkg,
  compareChecked,
  onToggleCompare,
  expanded: expandedProp,
  onToggleExpand,
}: {
  pkg: TravelPackage;
  compareChecked?: boolean;
  onToggleCompare?: (pkg: TravelPackage) => void;
  expanded?: boolean;
  onToggleExpand?: (pkg: TravelPackage) => void;
}) {
  const { t, language } = useI18n();
  const lang = termLang(language);
  const copy = DETAIL_COPY[lang];
  const fresh = isPriceFresh(pkg);
  /* 27/dez/2026: não existe checkout online de pacote — o CTA é
     pedido assistido (WhatsApp) e rotulado como tal; o link online
     é só voo e diz isso. Nunca prometer fluxo que não existe. */
  const href = packageSearchHref(pkg);
  const [expandedLocal, setExpandedLocal] = useState(false);
  const [compareLocal, setCompareLocal] = useState(false);
  const expanded = expandedProp ?? expandedLocal;
  const compare = compareChecked ?? compareLocal;

  return (
    <article className={`h-full overflow-hidden rounded-[5px] border border-white/10 bg-slate-900/60 xl:border-white/[0.12] xl:bg-[#0D1B36] ${expanded ? "xl:col-span-2" : ""}`}>
      <div className="grid h-full grid-cols-1 sm:grid-cols-[176px_minmax(0,1fr)] xl:grid-cols-[160px_minmax(0,1fr)] xl:grid-rows-[minmax(0,1fr)_auto]">
        <div className="relative h-24 overflow-hidden bg-slate-800 sm:h-full sm:min-h-[168px] xl:row-span-2 xl:min-h-0">
          <img
            src={getPackageImage(pkg)}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            referrerPolicy="no-referrer"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" aria-hidden />
          <span className="absolute left-2 top-2 rounded-[5px] border border-white/25 bg-slate-950/80 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-white">
            {t("packages.badge")}
          </span>
        </div>

        <div className="min-w-0 space-y-1.5 px-2.5 py-2.5 sm:px-4 md:space-y-2 md:py-3 xl:space-y-1 xl:px-3.5 xl:py-3">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h3 className="text-base font-black tracking-tight text-white md:text-lg">{pkg.destination}</h3>
            <span className="text-[11px] font-black uppercase tracking-widest" style={{ color: "#FF7A6E" }}>
              {pkg.destinationCountry} · {pkg.destinationCode}
            </span>
          </div>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-bold tabular-nums text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-sky-300" aria-hidden />
              {formatPackageDates(pkg, language || "pt")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BedDouble className="h-3.5 w-3.5 text-sky-300" aria-hidden />
              {pkg.nights} {t("packages.nights")} · {copy.travelers(pkg.travelers)}
            </span>
          </p>
          <p className="text-sm font-extrabold leading-snug text-white">{pkg.hotel.name}</p>
          {hasNamedHotel(pkg) ? (
            <p className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums text-slate-300">
              <span className="inline-flex items-center gap-0.5 text-amber-300" aria-label={`${pkg.hotel.stars} ★`}>
                {Array.from({ length: pkg.hotel.stars }).map((_, i) => (
                  <Star key={i} className="h-3.5 w-3.5 fill-current" aria-hidden />
                ))}
              </span>
              {pkg.hotel.rating.toLocaleString(language === "en" ? "en-US" : "pt-BR", {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}
              /{pkg.hotel.ratingScale}
              <span className="text-slate-400">· {t("packages.hotel")}</span>
            </p>
          ) : (
            <p className="text-xs font-bold text-slate-300">{t("packages.hotel")}</p>
          )}
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Plane className="h-3.5 w-3.5 text-sky-300" aria-hidden />
              {t("packages.includes_flights", { count: pkg.travelers })}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BedDouble className="h-3.5 w-3.5 text-sky-300" aria-hidden />
              {t("packages.includes_hotel", { nights: pkg.nights })}
            </span>
          </p>
          <label className="flex min-h-9 w-fit cursor-pointer items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-300">
            <input
              type="checkbox"
              checked={compare}
              onChange={() => (onToggleCompare ? onToggleCompare(pkg) : setCompareLocal((v) => !v))}
              aria-label={`${copy.compare}: ${pkg.destination}`}
              className="h-5 w-5 cursor-pointer rounded-[5px] accent-[#FA5F52]"
            />
            {copy.compare}
          </label>
        </div>

        <div className="flex flex-col gap-2 border-t border-white/10 px-2.5 py-2.5 sm:col-span-2 sm:px-4 xl:col-span-1 xl:flex-row xl:items-end xl:justify-between xl:gap-3 xl:px-3.5 xl:py-2.5">
          {fresh ? (
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{t("packages.total_for_2")}</p>
              <p className="text-2xl font-black tabular-nums leading-tight text-white xl:text-[22px] xl:leading-none">
                {formatPackagePrice(pkg, language || "pt")}
              </p>
              {formatPackageAlternativePrice(pkg, language || "pt") ? (
                <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-slate-300">
                  {copy.carryOn} · {pkg.priceAlternativeKind === "direct-return" ? copy.altDirectReturn : copy.altCheckedBag}:{" "}
                  {formatPackageAlternativePrice(pkg, language || "pt")}
                </p>
              ) : null}
              <p className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                <BadgeCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {t("packages.verified_on", { date: formatVerifiedDate(pkg, language || "pt") })}
              </p>
            </div>
          ) : (
            <div>
              <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-rose-300">
                <RefreshCw className="h-4 w-4 shrink-0" aria-hidden />
                {t("packages.reconfirm")}
              </p>
              <p className="mt-1 text-[11px] font-semibold leading-relaxed text-slate-300">
                {t("packages.reconfirm_desc", { date: formatVerifiedDate(pkg, language || "pt") })}
              </p>
            </div>
          )}
          <div className="mt-auto flex flex-col gap-2 lg:flex-row">
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => (onToggleExpand ? onToggleExpand(pkg) : setExpandedLocal((v) => !v))}
              className="inline-flex min-h-11 items-center gap-1 rounded-[5px] border border-white/15 bg-white/5 px-3 text-[11px] font-black uppercase tracking-widest text-white hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/70"
            >
              {expanded ? copy.hide : copy.details}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden />
            </button>
            <a
              href={buildPackageWhatsAppHref(pkg, lang, { fresh })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[5px] bg-blue-700 px-3 py-2 text-center text-[11px] font-black uppercase leading-tight tracking-wide text-white hover:bg-blue-600 focus-visible:ring-2 focus-visible:ring-white/70"
            >
              {fresh ? copy.chooseOnline : copy.reconfirmOnline}
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
            </a>
          </div>
          <p className="min-w-0 break-words text-[10px] font-medium leading-relaxed text-slate-300">{copy.togetherNote}{" "}
            <Link href={href} className="inline-block max-w-full break-words font-black underline underline-offset-2 hover:text-white">{copy.flightOnly}</Link>
          </p>
        </div>
      </div>

      {expanded ? (
        <div className="border-t border-white/10 bg-slate-950/50 px-3 py-3 sm:px-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">{copy.includes}</p>
              <p className="text-xs font-semibold text-slate-100">{t("packages.includes_flights", { count: pkg.travelers })}</p>
              <p className="text-xs font-semibold text-slate-100">{t("packages.includes_hotel", { nights: pkg.nights })}</p>
              <p className="text-xs font-semibold text-slate-100">
                {pkg.hotel.name}
                {hasNamedHotel(pkg) && (
                  <>
                    {" "}· {pkg.hotel.stars}★ ·{" "}
                    {pkg.hotel.rating.toLocaleString(language === "en" ? "en-US" : "pt-BR", {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    })}
                    /{pkg.hotel.ratingScale}
                  </>
                )}
              </p>
              <p className="text-xs font-semibold tabular-nums text-slate-100">
                {formatPackageDates(pkg, language || "pt")} · {pkg.nights} {t("packages.nights")}
              </p>
            </div>
            <dl className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3 border-b border-white/5 pb-1.5">
                <dt className="text-[10px] font-black uppercase tracking-widest text-slate-400">{copy.source}</dt>
                <dd className="text-right text-xs font-semibold text-slate-100">
                  {formatVerifiedDate(pkg, language || "pt")}
                  {fresh ? "" : ` · ${TERM_COPY[lang].expired}`}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-[10px] font-black uppercase tracking-widest text-slate-400">{TERM_COPY[lang].price}</dt>
                <dd className="text-right text-xs font-black tabular-nums text-white">
                  {fresh ? formatPackagePrice(pkg, language || "pt") : t("packages.reconfirm")}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      ) : null}
    </article>
  );
}
