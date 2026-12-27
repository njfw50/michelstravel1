/* ────────────────────────────────────────────────────────────────────
   /pacotes — Phase 1 site reform (2026-12-09, PREVIEW branch only).
   Sector 5 (Packages) presentation v0.1, sector plan v0.1.
   Dense terminal listing over the existing verified data
   (data/packages.json via lib/packages, unchanged): comparable rows,
   country filter, fresh-price toggle, sort, compare up to 4, detail
   expansion with honest "confirmar" rows. Fail-closed: a stale price
   is never shown and never used to order the list.
   ──────────────────────────────────────────────────────────────────── */
import { Link } from "wouter";
import { useMemo, useState } from "react";
import { ArrowLeft, BadgeCheck, Package as PackageIcon, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { SEO } from "@/components/SEO";
import { PackageCard, packageSearchHref } from "@/components/PackageCard";
import {
  formatPackageDates,
  formatPackagePrice,
  formatVerifiedDate,
  getPackages,
  hasNamedHotel,
  isPriceFresh,
  type TravelPackage,
} from "@/lib/packages";
import { FilterChip, SortSelect, StatePanel } from "@/components/admin-terminal";
import { TERM_COPY, termLang } from "@/components/search-terminal";

type PackageSort = "price" | "nights" | "earliest" | "rating";

const COPY = {
  pt: {
    allCountries: "Todos",
    freshOnly: "Preço verificado",
    sortPrice: "Menor preço (verificados primeiro)",
    sortNights: "Mais noites",
    sortEarliest: "Saída mais cedo",
    sortRating: "Nota do hotel",
    filteredTitle: "Nenhum pacote com esses filtros",
    filteredDetail: "Há pacotes, mas os filtros atuais escondem todos.",
    destination: "Destino",
    dates: "Datas",
    hotel: "Hotel",
    verified: "Verificação",
  },
  en: {
    allCountries: "All",
    freshOnly: "Verified price",
    sortPrice: "Lowest price (verified first)",
    sortNights: "Most nights",
    sortEarliest: "Earliest departure",
    sortRating: "Hotel rating",
    filteredTitle: "No package matches these filters",
    filteredDetail: "Packages exist, but the current filters hide all of them.",
    destination: "Destination",
    dates: "Dates",
    hotel: "Hotel",
    verified: "Verification",
  },
  es: {
    allCountries: "Todos",
    freshOnly: "Precio verificado",
    sortPrice: "Menor precio (verificados primero)",
    sortNights: "Más noches",
    sortEarliest: "Salida más temprana",
    sortRating: "Nota del hotel",
    filteredTitle: "Ningún paquete con esos filtros",
    filteredDetail: "Hay paquetes, pero los filtros actuales los ocultan todos.",
    destination: "Destino",
    dates: "Fechas",
    hotel: "Hotel",
    verified: "Verificación",
  },
} as const;

export default function Packages() {
  const { t, language } = useI18n();
  const lang = termLang(language);
  const term = TERM_COPY[lang];
  const copy = COPY[lang];
  /* Fail-closed honesto (vigia 21/dez 20:03): hotel sem nome
     confirmado ("a confirmar", ex. Retiro Terra Santa) nunca
     exibe estrela/nota — mesmo se um refresh trouxer 5★/8,6
     junto do nome não confirmado, o número é zerado aqui antes
     de qualquer cartão/comparação/ordenação. */
  const packages = getPackages().map((pkg) =>
    hasNamedHotel(pkg)
      ? pkg
      : { ...pkg, hotel: { ...pkg.hotel, stars: 0, rating: 0 } },
  );
  /* Intro honesta (vigia 21/dez/2026 04:03): sem nenhum preço
     fresco (fail-closed), a intro não promete preço fechado. */
  const anyFreshPrice = packages.some((pkg) => isPriceFresh(pkg));

  const [country, setCountry] = useState<string>("all");
  const [freshOnly, setFreshOnly] = useState(false);
  const [sortBy, setSortBy] = useState<PackageSort>("price");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareNotice, setCompareNotice] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const countries = useMemo(
    () => Array.from(new Set(packages.map((p) => p.destinationCountry))).sort(),
    [packages],
  );

  const visible = useMemo(() => {
    const filtered = packages.filter((pkg) => {
      if (country !== "all" && pkg.destinationCountry !== country) return false;
      if (freshOnly && !isPriceFresh(pkg)) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "nights":
          return b.nights - a.nights || a.destination.localeCompare(b.destination);
        case "earliest":
          return a.dates.start.localeCompare(b.dates.start);
        case "rating":
          return (hasNamedHotel(b) ? b.hotel.rating : -1) - (hasNamedHotel(a) ? a.hotel.rating : -1);
        case "price":
        default: {
          /* Fail-closed ordering: fresh prices first by amount; stale
             packages last, never ordered by their hidden price. */
          const fa = isPriceFresh(a);
          const fb = isPriceFresh(b);
          if (fa && fb) return a.price.amount - b.price.amount;
          if (fa) return -1;
          if (fb) return 1;
          return a.dates.start.localeCompare(b.dates.start);
        }
      }
    });
  }, [packages, country, freshOnly, sortBy]);

  const comparePackages = compareIds
    .map((id) => packages.find((p) => p.id === id))
    .filter((p): p is TravelPackage => !!p);

  const toggleCompare = (pkg: TravelPackage) => {
    setCompareNotice(null);
    setCompareIds((prev) => {
      if (prev.includes(pkg.id)) return prev.filter((id) => id !== pkg.id);
      if (prev.length >= 4) {
        setCompareNotice(term.compareFull);
        return prev;
      }
      return [...prev, pkg.id];
    });
  };

  const cell = "min-w-[118px] max-w-[180px] break-words border-b border-white/5 px-2 py-2 align-top text-xs font-semibold text-slate-100 sm:min-w-[150px] sm:px-3";
  const head = "min-w-[72px] max-w-[110px] break-words border-b border-white/5 px-2 py-2 align-top text-[10px] font-black uppercase tracking-wide text-slate-400 sm:min-w-[110px] sm:px-3 sm:tracking-widest";

  return (
    <div className="mt-journey min-h-screen">
      <SEO title={t("packages.seo_title")} description={t("packages.seo_desc")} path="/pacotes" />

      <section className="relative overflow-hidden bg-[#0B1B3A]">
        <div className="absolute inset-0">
          <img src="/images/hero-jet-sunset.jpg" alt="" className="h-full w-full object-cover opacity-30" />
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/60 via-slate-950/40 to-slate-950" aria-hidden />
        </div>
        <div className="relative z-10 mx-auto w-full max-w-7xl px-2.5 pb-3 pt-2.5 sm:px-4 md:pb-5 md:pt-4">
          <Link
            href="/"
            className="mb-2 flex min-h-8 w-fit items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-200 hover:text-white md:mb-4 md:min-h-9 md:text-[11px]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> {t("packages.back_home")}
          </Link>
          <span className="inline-flex items-center gap-2 rounded-[5px] border border-white/20 bg-slate-950/70 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-white">
            <PackageIcon className="h-3.5 w-3.5" style={{ color: "#FA5F52" }} aria-hidden />
            {t("packages.badge")}
          </span>
          <h1 className="mt-2 max-w-3xl text-xl font-black leading-tight tracking-tight text-white md:mt-3 md:text-[32px] md:leading-[1.05]">
            {t("packages.title")}
          </h1>
          <p className="mt-1 max-w-2xl text-xs font-medium leading-snug text-slate-100 md:mt-2 md:text-sm md:leading-relaxed">{t(anyFreshPrice ? "packages.subtitle" : "packages.subtitle_reconfirm")}</p>
          <p className="mt-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-slate-300 md:mt-3 md:text-[11px]">
            <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden />
            {t(anyFreshPrice ? "packages.provenance_line" : "packages.provenance_reconfirm")}
          </p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl space-y-2 px-2 pb-24 pt-2 sm:px-4 md:space-y-3 md:pb-10 md:pt-3">
        <div className="flex flex-col gap-1.5 rounded-[5px] border border-white/10 bg-slate-900/60 px-2.5 py-2 sm:px-4 lg:flex-row lg:flex-wrap lg:items-center lg:gap-2 lg:py-2.5">
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 lg:flex-wrap lg:overflow-visible" role="group" aria-label={copy.destination}>
            <FilterChip active={country === "all"} onClick={() => setCountry("all")} count={packages.length}>
              {copy.allCountries}
            </FilterChip>
            {countries.map((c) => (
              <FilterChip
                key={c}
                active={country === c}
                onClick={() => setCountry(c)}
                count={packages.filter((p) => p.destinationCountry === c).length}
              >
                {c}
              </FilterChip>
            ))}
            <FilterChip active={freshOnly} onClick={() => setFreshOnly((v) => !v)}>
              {copy.freshOnly}
            </FilterChip>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-3 lg:ml-auto">
            <span className="text-[11px] font-black uppercase tracking-widest text-emerald-300">
              {term.resultsCount(visible.length)}
            </span>
            <SortSelect
              label={term.sort}
              value={sortBy}
              onChange={(v) => setSortBy(v as PackageSort)}
              options={[
                { value: "price", label: copy.sortPrice },
                { value: "nights", label: copy.sortNights },
                { value: "earliest", label: copy.sortEarliest },
                { value: "rating", label: copy.sortRating },
              ]}
            />
          </div>
        </div>

        <p className="hidden px-1 text-[11px] font-medium text-slate-300 xl:block">{t("packages.note")}</p>

        {compareNotice ? (
          <p role="alert" className="rounded-[5px] border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-200">
            {compareNotice}
          </p>
        ) : null}

        {compareIds.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-[5px] border border-white/15 bg-slate-950/70 px-3 py-2">
            <span className="text-[11px] font-black uppercase tracking-widest text-white">{term.compareTitle(compareIds.length)}</span>
            <span className="text-[11px] font-medium text-slate-400">{term.compareHint}</span>
            <button
              type="button"
              onClick={() => setCompareOpen((v) => !v)}
              aria-expanded={compareOpen}
              className="ml-auto min-h-9 rounded-[5px] bg-blue-700 px-3 text-[10px] font-black uppercase tracking-widest text-white hover:bg-blue-600"
            >
              {compareOpen ? term.close : term.compare}
            </button>
          </div>
        ) : null}

        {compareOpen && comparePackages.length > 0 ? (
          <section aria-label={term.compareTitle(comparePackages.length)} className="overflow-hidden rounded-[5px] border border-white/15 bg-slate-900/80">
            <header className="flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4">
              <h2 className="text-xs font-black uppercase tracking-widest text-white">{term.compareTitle(comparePackages.length)}</h2>
              <div className="ml-auto flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCompareIds([]);
                    setCompareOpen(false);
                  }}
                  className="min-h-9 rounded-[5px] border border-white/15 bg-white/5 px-3 text-[10px] font-black uppercase tracking-widest text-white hover:bg-white/10"
                >
                  {term.clear}
                </button>
                <button
                  type="button"
                  onClick={() => setCompareOpen(false)}
                  aria-label={term.close}
                  className="inline-flex min-h-9 items-center gap-1 rounded-[5px] border border-white/15 bg-white/5 px-3 text-[10px] font-black uppercase tracking-widest text-white hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" aria-hidden /> {term.close}
                </button>
              </div>
            </header>
            <div className="overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-0 border-collapse text-left">
                <tbody>
                  <tr>
                    <th scope="row" className={head}>{copy.destination}</th>
                    {comparePackages.map((pkg) => (
                      <td key={pkg.id} className={cell}>
                        <span className="font-black text-white">{pkg.destination}</span>
                        <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                          {pkg.destinationCountry} · {pkg.destinationCode}
                        </span>
                        <button type="button" onClick={() => toggleCompare(pkg)} className="mt-1 text-[10px] font-black uppercase tracking-widest text-rose-300 underline">
                          {term.remove}
                        </button>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className={head}>{term.price}</th>
                    {comparePackages.map((pkg) => (
                      <td key={pkg.id} className={`${cell} tabular-nums`}>
                        {isPriceFresh(pkg) ? (
                          <>
                            <span className="font-black text-white">{formatPackagePrice(pkg, language || "pt")}</span>
                            <span className="block text-[10px] uppercase tracking-widest text-slate-400">{t("packages.total_for_2")}</span>
                          </>
                        ) : (
                          <span className="font-black uppercase tracking-widest text-rose-300">{t("packages.reconfirm")}</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className={head}>{copy.dates}</th>
                    {comparePackages.map((pkg) => (
                      <td key={pkg.id} className={`${cell} tabular-nums`}>
                        {formatPackageDates(pkg, language || "pt")}
                        <span className="block">
                          {pkg.nights} {t("packages.nights")} · {pkg.travelers} {lang === "en" ? "travelers" : lang === "es" ? "personas" : "pessoas"}
                        </span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className={head}>{copy.hotel}</th>
                    {comparePackages.map((pkg) => (
                      <td key={pkg.id} className={`${cell} tabular-nums`}>
                        {pkg.hotel.name}
                        {hasNamedHotel(pkg) && (
                          <span className="block">
                            {pkg.hotel.stars}★ ·{" "}
                            {pkg.hotel.rating.toLocaleString(language === "en" ? "en-US" : "pt-BR", {
                              minimumFractionDigits: 1,
                              maximumFractionDigits: 1,
                            })}
                            /{pkg.hotel.ratingScale}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className={head}>{term.baggage} · {term.rules}</th>
                    {comparePackages.map((pkg) => (
                      <td key={pkg.id} className={cell}>
                        <span className="font-bold text-amber-300">{term.confirm}</span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className={head}>{copy.verified}</th>
                    {comparePackages.map((pkg) => (
                      <td key={pkg.id} className={`${cell} tabular-nums`}>
                        {formatVerifiedDate(pkg, language || "pt")}
                        {isPriceFresh(pkg) ? null : <span className="block font-black uppercase tracking-widest text-rose-300">{term.expired}</span>}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className={head}>{term.select}</th>
                    {comparePackages.map((pkg) => (
                      <td key={pkg.id} className={cell}>
                        <Link
                          href={packageSearchHref(pkg)}
                          className="inline-flex min-h-10 w-full items-center justify-center whitespace-normal break-words rounded-[5px] bg-blue-700 px-2 py-1.5 text-center text-[11px] font-black uppercase leading-tight tracking-wide text-white hover:bg-blue-600 focus-visible:ring-2 focus-visible:ring-white/70"
                        >
                          {term.select}
                        </Link>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {packages.length === 0 ? (
          <StatePanel kind="empty" title={t("packages.empty")} />
        ) : visible.length === 0 ? (
          <div className="space-y-2">
            <StatePanel kind="empty" title={copy.filteredTitle} detail={copy.filteredDetail} />
            <button
              type="button"
              onClick={() => {
                setCountry("all");
                setFreshOnly(false);
              }}
              className="min-h-10 rounded-[5px] border border-white/15 bg-white/5 px-4 text-[11px] font-black uppercase tracking-widest text-white hover:bg-white/10"
            >
              {term.clearFilters}
            </button>
          </div>
        ) : (
          <div className="grid w-full gap-2 md:gap-3 lg:mx-auto lg:max-w-[980px]">
            {/* Coluna única larga (vigia 21/dez 20:03): em 2 colunas
                xl o rodapé do cartão espremia/cortava o texto. */}
            {visible.map((pkg) => (
              <PackageCard
                key={pkg.id}
                pkg={pkg}
                compareChecked={compareIds.includes(pkg.id)}
                onToggleCompare={toggleCompare}
                expanded={expandedId === pkg.id}
                onToggleExpand={(p) => setExpandedId((prev) => (prev === p.id ? null : p.id))}
              />
            ))}
          </div>
        )}

        <p className="mx-auto max-w-2xl pt-2 text-center text-xs font-medium leading-relaxed text-slate-400">
          {t("packages.footer_note")}
        </p>
      </section>
    </div>
  );
}
