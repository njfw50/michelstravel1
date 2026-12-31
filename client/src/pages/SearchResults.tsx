/* ────────────────────────────────────────────────────────────────────
   /search — Phase 1 site reform (2026-12-09, PREVIEW branch only).
   Sector 4 (Search & Results) v0.1, sector plan v0.1.
   Dense terminal in Senior harmony: summary bar, three tiers
   (Econômica / Custo-benefício / Conforto where data supports them),
   comparable dense offer rows, filters/sort, compare up to 4,
   baggage + change/refund rules visible, carry-on vs checked-bag
   prices, honest loading/empty/error/expired states, keyboard
   J/K/Enter/C/Esc, 390px responsive, 5px radius, coral never on
   royal. Data/APIs unchanged: useFlightSearch + FlightOffer +
   selectTiers. Choosing an option goes to the online booking
   flow (/book/:id) — never to WhatsApp/contact (owner rule
   2026-12-09: contact lives only in the contacts/footer area).
   Unknown field = "confirmar".
   Booking flow / Duffel issuance / Stripe: untouched (out of scope).
   ──────────────────────────────────────────────────────────────────── */
import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { useSearch, Link } from "wouter";
import { FlightSearchForm } from "@/components/FlightSearchForm";
import { useFlightSearch, type FlightSearchQuery } from "@/hooks/use-flights";
import { ArrowRight, Filter, Info } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { useI18n } from "@/lib/i18n";
import { JourneyHeader } from "@/components/JourneyHeader";
import { useAuth } from "@/hooks/use-auth";
import { SEO } from "@/components/SEO";
import { parseISO, isValid } from "date-fns";
import type { QuoteTierKey } from "@/lib/contact";
import {
  formatDurationISO,
  offerHasCheckedBag,
  offerIsFlexible,
  offerStops,
  parseDurationToMinutes,
  selectTiers,
  sumBaggageType,
  type TierPick,
  type TierReason,
} from "@/lib/flight-tiers";
import type { FlightOffer } from "@shared/schema";
import { FilterChip, SortSelect, StatePanel } from "@/components/admin-terminal";
import {
  BagPriceLines,
  CompareOffers,
  DenseOfferRow,
  SkeletonRows,
  SliceLine,
  TERM_COPY,
  isOfferExpired,
  rulesText,
  stopsText,
  termLang,
  type TermLang,
} from "@/components/search-terminal";

type SortOption = "best" | "cheapest" | "fastest" | "earliest-departure" | "earliest-arrival";
type StopsFilter = "all" | "direct" | "up-to-1" | "2plus";
type TimeBucket = "any" | "morning" | "afternoon" | "evening" | "night";

const TIER_COPY: Record<
  TermLang,
  {
    sectionTitle: string;
    sectionSubtitle: string;
    names: Record<QuoteTierKey, string>;
    reasons: Record<TierReason, string>;
    vsCheapest: string;
    choose: string;
    showAll: (count: number) => string;
    showTiersOnly: string;
  }
> = {
  pt: {
    sectionTitle: "Escolha como você quer viajar",
    sectionSubtitle: "Três opções para as mesmas datas — preço da tarifa, com e sem mala despachada.",
    names: { economica: "Econômica", "custo-beneficio": "Custo-benefício", conforto: "Conforto" },
    reasons: {
      cheapest: "Menor preço",
      direct: "Voo direto",
      fewer_stops: "Menos paradas",
      checked_bag: "Mala despachada incluída",
      shorter: "Viagem mais curta",
      flexible: "Alteração/reembolso flexível",
    },
    vsCheapest: "vs. a mais barata",
    choose: "Escolher esta opção",
    showAll: (count) => `Ver todas as ${count} opções`,
    showTiersOnly: "Mostrar só as 3 opções",
  },
  en: {
    sectionTitle: "Choose how you want to travel",
    sectionSubtitle: "Three options for the same dates — fare price, with and without a checked bag.",
    names: { economica: "Budget", "custo-beneficio": "Best value", conforto: "Comfort" },
    reasons: {
      cheapest: "Lowest price",
      direct: "Nonstop flight",
      fewer_stops: "Fewer stops",
      checked_bag: "Checked bag included",
      shorter: "Shorter trip",
      flexible: "Flexible change/refund",
    },
    vsCheapest: "vs. the cheapest",
    choose: "Choose this option",
    showAll: (count) => `See all ${count} options`,
    showTiersOnly: "Show only the 3 options",
  },
  es: {
    sectionTitle: "Elige cómo quieres viajar",
    sectionSubtitle: "Tres opciones para las mismas fechas — precio de la tarifa, con y sin maleta facturada.",
    names: { economica: "Económica", "custo-beneficio": "Mejor valor", conforto: "Comodidad" },
    reasons: {
      cheapest: "Precio más bajo",
      direct: "Vuelo directo",
      fewer_stops: "Menos escalas",
      checked_bag: "Maleta facturada incluida",
      shorter: "Viaje más corto",
      flexible: "Cambio/reembolso flexible",
    },
    vsCheapest: "vs. la más barata",
    choose: "Elegir esta opción",
    showAll: (count) => `Ver todas las ${count} opciones`,
    showTiersOnly: "Mostrar solo las 3 opciones",
  },
};

function departureHour(offer: FlightOffer): number | null {
  const iso = offer.slices?.[0]?.segments?.[0]?.departureTime || offer.departureTime;
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.getHours();
}

function inTimeBucket(offer: FlightOffer, bucket: TimeBucket): boolean {
  if (bucket === "any") return true;
  const h = departureHour(offer);
  if (h === null) return false;
  if (bucket === "morning") return h >= 6 && h < 12;
  if (bucket === "afternoon") return h >= 12 && h < 18;
  if (bucket === "evening") return h >= 18 && h < 24;
  return h >= 0 && h < 6;
}

function timeValue(iso: string | undefined): number {
  if (!iso) return Number.MAX_SAFE_INTEGER;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
}

/** One of the three tiers, dense. "Escolher esta opção" is the
 *  primary CTA and goes to the normal online booking flow
 *  (/book/:id) — no WhatsApp/contact in the sales process (owner
 *  rule 2026-12-09). An expired tier cannot be chosen — it asks
 *  for a recheck instead. */
function TierCard({
  pick,
  lang,
  formatPrice,
  onRecheck,
}: {
  pick: TierPick;
  lang: TermLang;
  formatPrice: (amount: number) => string;
  onRecheck: () => void;
}) {
  const copy = TIER_COPY[lang];
  const term = TERM_COPY[lang];
  const { offer } = pick;
  const slices = Array.isArray(offer.slices) ? offer.slices : [];
  const expired = isOfferExpired(offer);
  const bookUrl = `/book/${offer.id}${typeof window !== "undefined" ? window.location.search : ""}`;
  return (
    <article className="flex flex-col gap-2 overflow-hidden rounded-[5px] border border-white/10 bg-slate-900/60 px-3 py-2.5 md:gap-3 md:px-4 md:py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span
          className="rounded-[5px] px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-white"
          style={{ backgroundColor: "#1E3A5F", boxShadow: "inset 0 -2px 0 #FA5F52" }}
        >
          {copy.names[pick.key]}
        </span>
        <div className="text-right">
          <p className="text-sm font-black leading-tight text-white">{offer.airline}</p>
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{offer.flightNumber}</p>
        </div>
      </div>

      <div className="flex items-end justify-between gap-3">
        <BagPriceLines offer={offer} lang={lang} formatPrice={formatPrice} align="left" />
        {pick.priceDelta > 0 ? (
          <p className="text-right text-[11px] font-black uppercase tracking-widest text-amber-300">
            +{formatPrice(pick.priceDelta)}
            <span className="block font-bold normal-case tracking-normal text-slate-400">{copy.vsCheapest}</span>
          </p>
        ) : null}
      </div>

      {pick.reasons.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {pick.reasons.map((reason) => (
            <span
              key={reason}
              className="rounded-[5px] border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-emerald-300"
            >
              {copy.reasons[reason]}
            </span>
          ))}
        </div>
      ) : null}

      <div className="space-y-1.5">
        {slices.length > 0 ? (
          slices.map((slice, i) => <SliceLine key={i} slice={slice} index={i} total={slices.length} lang={lang} />)
        ) : (
          <p className="text-xs font-semibold text-slate-300">
            {formatDurationISO(offer.duration) || term.confirm} · {stopsText(offer, lang)}
          </p>
        )}
      </div>

      <div className="space-y-0.5 text-[11px] font-semibold text-slate-300">
        <p>
          {term.carryOn(sumBaggageType(offer, "carry_on"))} · {term.checkedBag(sumBaggageType(offer, "checked"))}
        </p>
        <p>{rulesText(offer, lang)}</p>
        {expired ? <p className="font-black uppercase tracking-widest text-rose-300">{term.expired}</p> : null}
      </div>

      <div className="mt-auto space-y-2 pt-1">
        {expired ? (
          <button
            type="button"
            onClick={onRecheck}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[5px] px-3 text-[11px] font-black uppercase tracking-widest text-white focus-visible:ring-2 focus-visible:ring-white/70"
            style={{ backgroundColor: "#7C2D12" }}
          >
            {term.recheck}
          </button>
        ) : (
          <Link
            href={bookUrl}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[5px] bg-blue-700 px-3 text-[11px] font-black uppercase tracking-widest text-white hover:bg-blue-600 focus-visible:ring-2 focus-visible:ring-white/70"
          >
            {copy.choose}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        )}
      </div>
    </article>
  );
}

export default function SearchResults() {
  const searchString = useSearch();
  const { user } = useAuth();
  const { language } = useI18n();
  const lang = termLang(language);
  const term = TERM_COPY[lang];
  const searchParams = useMemo(() => new URLSearchParams(searchString), [searchString]);

  const tripType = searchParams.get("tripType");
  const legsRaw = searchParams.get("legs");
  const isRoundTrip = !!searchParams.get("returnDate");
  const isMultiCity = tripType === "multi-city" && !!legsRaw;

  const multiCityLegs = useMemo(() => {
    try {
      return isMultiCity ? JSON.parse(legsRaw!) : [];
    } catch {
      return [];
    }
  }, [isMultiCity, legsRaw]);

  const params: FlightSearchQuery = useMemo(
    () =>
      isMultiCity
        ? {
            origin: multiCityLegs[0]?.origin || "",
            destination: multiCityLegs[0]?.destination || "",
            date: multiCityLegs[0]?.date || "",
            passengers: searchParams.get("passengers") || "1",
            adults: searchParams.get("adults") || "1",
            children: searchParams.get("children") || "0",
            infants: searchParams.get("infants") || "0",
            childAges: searchParams.get("childAges") || undefined,
            infantAges: searchParams.get("infantAges") || undefined,
            cabinClass: searchParams.get("cabinClass") || "economy",
            tripType: "multi-city",
            legs: legsRaw || undefined,
          }
        : {
            origin: searchParams.get("origin") || "",
            /* Alias legado "dest" (links do AdStudio e da reforma de
               /destinos): sem ele o destino sumia e a busca abria vazia.
               "destination" canônico tem prioridade. */
            destination: searchParams.get("destination") || searchParams.get("dest") || "",
            date: searchParams.get("date") || "",
            passengers: searchParams.get("passengers") || "1",
            adults: searchParams.get("adults") || "1",
            children: searchParams.get("children") || "0",
            infants: searchParams.get("infants") || "0",
            childAges: searchParams.get("childAges") || undefined,
            infantAges: searchParams.get("infantAges") || undefined,
            cabinClass: searchParams.get("cabinClass") || "economy",
            returnDate: searchParams.get("returnDate") || undefined,
            tripType: searchParams.get("tripType") || "one-way",
          },
    [isMultiCity, multiCityLegs, searchParams, legsRaw],
  );

  const hasQuery = !!(params.origin && params.destination && params.date);
  const { data: flights, isLoading, isFetching, isError, error, refetch } = useFlightSearch(params);

  const [selectedOutboundKey, setSelectedOutboundKey] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>("cheapest");
  const [stopsFilter, setStopsFilter] = useState<StopsFilter>("all");
  const [selectedAirlines, setSelectedAirlines] = useState<Set<string>>(new Set());
  const [priceRange, setPriceRange] = useState<[number, number] | null>(null);
  const [checkedOnly, setCheckedOnly] = useState(false);
  const [flexibleOnly, setFlexibleOnly] = useState(false);
  const [timeBucket, setTimeBucket] = useState<TimeBucket>("any");
  const [showAllOffers, setShowAllOffers] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareNotice, setCompareNotice] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const rowRefs = useRef<Map<string, HTMLElement>>(new Map());
  const focusedIndexRef = useRef(0);

  const priceLocale = language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR";
  const searchKey = useMemo(() => JSON.stringify(params), [params]);

  useEffect(() => {
    setSelectedOutboundKey(null);
    setShowAllOffers(false);
    setCompareIds([]);
    setCompareOpen(false);
    setExpandedId(null);
  }, [searchKey]);

  const isSearching = hasQuery && (isLoading || isFetching) && !flights;

  const priceExtents = useMemo(() => {
    if (!flights || flights.length === 0) return { min: 0, max: 10000 };
    const prices = flights.map((f) => f.price);
    return { min: Math.floor(Math.min(...prices)), max: Math.ceil(Math.max(...prices)) };
  }, [flights]);

  const uniqueAirlines = useMemo(() => {
    if (!flights) return [];
    return Array.from(new Set(flights.map((f) => f.airline))).sort();
  }, [flights]);

  const defaultValues = useMemo(() => {
    const parseDate = (d: string | undefined) => {
      if (!d) return undefined;
      const parsed = parseISO(d);
      return isValid(parsed) ? parsed : undefined;
    };
    const { date, returnDate, ...rest } = params;
    return {
      ...rest,
      origin: params.origin || "",
      destination: params.destination || "",
      passengers: params.passengers || "1",
      date: parseDate(date),
      returnDate: parseDate(returnDate),
      tripType: params.tripType || (isRoundTrip ? "round-trip" : "one-way"),
      legs: isMultiCity
        ? multiCityLegs.map((l: { origin: string; destination: string; date: string }) => ({
            ...l,
            date: parseDate(l.date),
          }))
        : undefined,
    };
  }, [params, isRoundTrip, isMultiCity, multiCityLegs]);

  const compareFlights = useCallback(
    (a: FlightOffer, b: FlightOffer) => {
      switch (sortBy) {
        case "cheapest":
          return a.price - b.price;
        case "fastest":
          return parseDurationToMinutes(a.slices?.[0]?.duration || a.duration) - parseDurationToMinutes(b.slices?.[0]?.duration || b.duration);
        case "earliest-departure":
          return timeValue(a.slices?.[0]?.segments?.[0]?.departureTime || a.departureTime) - timeValue(b.slices?.[0]?.segments?.[0]?.departureTime || b.departureTime);
        case "earliest-arrival":
          return timeValue(a.slices?.[0]?.segments?.[a.slices[0].segments.length - 1]?.arrivalTime || a.arrivalTime) - timeValue(b.slices?.[0]?.segments?.[b.slices[0].segments.length - 1]?.arrivalTime || b.arrivalTime);
        case "best":
        default:
          return (
            a.price * 0.6 + parseDurationToMinutes(a.slices?.[0]?.duration || a.duration) * 0.4 -
            (b.price * 0.6 + parseDurationToMinutes(b.slices?.[0]?.duration || b.duration) * 0.4)
          );
      }
    },
    [sortBy],
  );

  const filteredAndSortedFlights = useMemo(() => {
    if (!flights) return [];
    const filtered = flights.filter((flight) => {
      const stops = offerStops(flight);
      if (stopsFilter === "direct" && stops !== 0) return false;
      if (stopsFilter === "up-to-1" && stops > 1) return false;
      if (stopsFilter === "2plus" && stops < 2) return false;
      if (selectedAirlines.size > 0 && !selectedAirlines.has(flight.airline)) return false;
      if (priceRange && (flight.price < priceRange[0] || flight.price > priceRange[1])) return false;
      if (checkedOnly && !offerHasCheckedBag(flight)) return false;
      if (flexibleOnly && !offerIsFlexible(flight)) return false;
      if (!inTimeBucket(flight, timeBucket)) return false;
      return true;
    });
    return [...filtered].sort(compareFlights);
  }, [flights, stopsFilter, selectedAirlines, priceRange, checkedOnly, flexibleOnly, timeBucket, compareFlights]);

  /* An expired fare is never a tier: tiers come only from offers still
     valid; expired rows stay in the full list, struck, with recheck. */
  const tiers = useMemo(
    () => selectTiers(filteredAndSortedFlights.filter((f) => !isOfferExpired(f))),
    [filteredAndSortedFlights],
  );
  const travelersCount = Number(params.adults || 1) + Number(params.children || 0) + Number(params.infants || 0);

  const getOutboundKey = useCallback((flight: FlightOffer) => {
    if (!flight.slices?.[0]) return flight.id;
    return flight.slices[0].segments.map((seg) => `${seg.flightNumber}-${seg.departureTime}`).join("|");
  }, []);

  const offerMatrix = useMemo(() => {
    if (!isRoundTrip || !flights?.length) return null;
    const outboundMap = new Map<string, { offer: FlightOffer; lowestPrice: number }>();
    flights.forEach((f) => {
      if (!f.slices || f.slices.length < 2) return;
      const obKey = getOutboundKey(f);
      const existing = outboundMap.get(obKey);
      if (!existing || f.price < existing.lowestPrice) {
        outboundMap.set(obKey, { offer: f, lowestPrice: f.price });
      }
    });
    return outboundMap.size > 0 ? { outboundMap } : null;
  }, [flights, isRoundTrip, getOutboundKey]);

  const activeFilterCount =
    (stopsFilter !== "all" ? 1 : 0) +
    (selectedAirlines.size > 0 ? 1 : 0) +
    (priceRange && (priceRange[0] > priceExtents.min || priceRange[1] < priceExtents.max) ? 1 : 0) +
    (checkedOnly ? 1 : 0) +
    (flexibleOnly ? 1 : 0) +
    (timeBucket !== "any" ? 1 : 0);

  const clearFilters = useCallback(() => {
    setStopsFilter("all");
    setSelectedAirlines(new Set());
    setPriceRange(null);
    setCheckedOnly(false);
    setFlexibleOnly(false);
    setTimeBucket("any");
  }, []);

  const formatPrice = useCallback(
    (amount: number) => {
      const currency = flights?.[0]?.currency || "USD";
      return new Intl.NumberFormat(priceLocale, {
        style: "currency",
        currency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(amount);
    },
    [flights, priceLocale],
  );

  const toggleCompare = useCallback(
    (offer: FlightOffer) => {
      setCompareNotice(null);
      setCompareIds((prev) => {
        if (prev.includes(offer.id)) return prev.filter((id) => id !== offer.id);
        if (prev.length >= 4) {
          setCompareNotice(term.compareFull);
          return prev;
        }
        return [...prev, offer.id];
      });
    },
    [term.compareFull],
  );

  const compareOffers = useMemo(
    () => compareIds.map((id) => (flights || []).find((f) => f.id === id)).filter((f): f is FlightOffer => !!f),
    [compareIds, flights],
  );

  const visibleList = useMemo(() => {
    if (offerMatrix && selectedOutboundKey) {
      return filteredAndSortedFlights.filter((f) => getOutboundKey(f) === selectedOutboundKey);
    }
    return filteredAndSortedFlights;
  }, [filteredAndSortedFlights, offerMatrix, selectedOutboundKey, getOutboundKey]);

  /* Keyboard: J/K move, Enter detail, C compare, Esc close.
     Ignored while typing in a field. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        if (e.key !== "Escape") return;
      }
      if (e.key === "Escape") {
        setCompareOpen(false);
        setExpandedId(null);
        return;
      }
      if (!showAllOffers && tiers.length > 0) return;
      const list = visibleList;
      if (list.length === 0) return;
      const key = e.key.toLowerCase();
      if (key === "j" || key === "k") {
        e.preventDefault();
        const next = Math.min(list.length - 1, Math.max(0, focusedIndexRef.current + (key === "j" ? 1 : -1)));
        focusedIndexRef.current = next;
        rowRefs.current.get(list[next].id)?.focus();
      } else if (key === "enter" && target?.dataset?.offerId) {
        const offer = list.find((f) => f.id === target.dataset.offerId);
        if (offer) setExpandedId((prev) => (prev === offer.id ? null : offer.id));
      } else if (key === "c" && target?.dataset?.offerId) {
        const offer = list.find((f) => f.id === target.dataset.offerId);
        if (offer) toggleCompare(offer);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visibleList, showAllOffers, tiers.length, toggleCompare]);

  const showTwoStepFlow = isRoundTrip && offerMatrix !== null;
  const summaryRoute = params.origin && params.destination ? `${params.origin} → ${params.destination}` : term.completeSearch;
  const cabinLabel = (() => {
    const c = String(params.cabinClass || "economy").toLowerCase();
    const map: Record<string, Record<string, string>> = {
      economy: { pt: "Econômica", en: "Economy", es: "Económica" },
      premium_economy: { pt: "Econômica premium", en: "Premium economy", es: "Económica premium" },
      business: { pt: "Executiva", en: "Business", es: "Ejecutiva" },
      first: { pt: "Primeira classe", en: "First class", es: "Primera clase" },
    };
    return map[c]?.[lang] || c;
  })();
  const summaryDates = [params.date, params.returnDate].filter(Boolean).join(" · ");

  const filterRail = (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.18em] text-white">
          <Filter className="h-4 w-4 text-sky-300" aria-hidden /> {term.filters}
          {activeFilterCount > 0 ? (
            <span className="rounded-[5px] bg-blue-700 px-1.5 py-0.5 text-[10px] font-black text-white">{activeFilterCount}</span>
          ) : null}
        </h2>
        {activeFilterCount > 0 ? (
          <button type="button" onClick={clearFilters} className="min-h-9 text-[10px] font-black uppercase tracking-widest text-sky-300 hover:text-white">
            {term.clearFilters}
          </button>
        ) : null}
      </div>

      <div className="space-y-2">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{term.stopsLabel}</p>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", term.allStops],
              ["direct", term.nonstop],
              ["up-to-1", term.upToOneStop],
              ["2plus", term.twoPlusStops],
            ] as Array<[StopsFilter, string]>
          ).map(([value, label]) => (
            <FilterChip key={value} active={stopsFilter === value} onClick={() => setStopsFilter(value)}>
              {label}
            </FilterChip>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <FilterChip active={checkedOnly} onClick={() => setCheckedOnly((v) => !v)}>
          {term.checkedIncludedFilter}
        </FilterChip>
        <FilterChip active={flexibleOnly} onClick={() => setFlexibleOnly((v) => !v)}>
          {term.flexibleFilter}
        </FilterChip>
      </div>

      <div className="space-y-2">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{term.departureTime}</p>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["any", term.anyTime],
              ["morning", term.morning],
              ["afternoon", term.afternoon],
              ["evening", term.evening],
              ["night", term.night],
            ] as Array<[TimeBucket, string]>
          ).map(([value, label]) => (
            <FilterChip key={value} active={timeBucket === value} onClick={() => setTimeBucket(value)}>
              {label}
            </FilterChip>
          ))}
        </div>
      </div>

      {flights && flights.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{term.priceRange}</p>
            <span className="text-[11px] font-black tabular-nums text-white">{formatPrice(priceRange?.[1] ?? priceExtents.max)}</span>
          </div>
          <Slider
            min={priceExtents.min}
            max={priceExtents.max}
            value={priceRange || [priceExtents.min, priceExtents.max]}
            onValueChange={(v) => setPriceRange([v[0], v[1]])}
            aria-label={term.priceRange}
          />
          <div className="flex justify-between text-[10px] font-bold tabular-nums text-slate-400">
            <span>{formatPrice(priceRange?.[0] ?? priceExtents.min)}</span>
            <span>{formatPrice(priceRange?.[1] ?? priceExtents.max)}</span>
          </div>
        </div>
      ) : null}

      {uniqueAirlines.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="text-[10px] font-black uppercase tracking-widest text-slate-400">{term.airlines}</legend>
          <div className="space-y-1">
            {uniqueAirlines.map((airline) => (
              <label key={airline} className="flex min-h-9 cursor-pointer items-center gap-2.5 text-xs font-bold text-slate-200 hover:text-white">
                <input
                  type="checkbox"
                  checked={selectedAirlines.has(airline)}
                  onChange={() =>
                    setSelectedAirlines((prev) => {
                      const next = new Set(prev);
                      if (next.has(airline)) next.delete(airline);
                      else next.add(airline);
                      return next;
                    })
                  }
                  className="h-5 w-5 shrink-0 cursor-pointer rounded-[5px] accent-[#FA5F52]"
                />
                <span className="truncate">{airline}</span>
                <span className="ml-auto text-[10px] tabular-nums text-slate-400">
                  {(flights || []).filter((f) => f.airline === airline).length}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
    </div>
  );

  return (
    <div className="mt-journey min-h-screen">
      <SEO title={lang === "en" ? "Search results" : lang === "es" ? "Resultados de búsqueda" : "Resultados da busca"} path="/search" noindex={true} />
      <div className="mx-auto w-full max-w-7xl px-2 pb-24 pt-2 sm:px-4 md:pb-10 md:pt-5">
        {/* Anônimo não fez Entrada/Cadastro: sem tracker e sem
            "Passo 3 de 7" indevido (vigia 21/dez 20:03; mesmo
            precedente de Minhas Viagens). A faixa da MIA fica. */}
        <div className="mb-3"><JourneyHeader step={user ? 3 : undefined} miaKey="journey.mia_3" /></div>
        <div className="overflow-hidden rounded-[5px] border border-white/10 bg-slate-900/60">
          <FlightSearchForm defaultValues={defaultValues as never} isCompact={true} className="border-none !bg-transparent shadow-none" />
        </div>

        <div className="mt-2 space-y-2 md:mt-3 md:space-y-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[5px] border border-white/10 bg-slate-900/60 px-3 py-2.5 sm:px-4">
            <h1 className="text-base font-black tracking-tight text-white sm:text-lg">
              <span>{summaryRoute}</span>{" "}
              {summaryDates ? <span className="ml-1 text-xs font-bold tabular-nums text-slate-300">{summaryDates}</span> : null}
            </h1>{" "}
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-300">
              {travelersCount} {lang === "en" ? (travelersCount === 1 ? "traveler" : "travelers") : lang === "es" ? (travelersCount === 1 ? "persona" : "personas") : travelersCount === 1 ? "pessoa" : "pessoas"} · {cabinLabel}
            </span>
            {!isSearching && hasQuery && !isError ? (
              <span className="text-[11px] font-black uppercase tracking-widest text-emerald-300">
                {term.resultsCount(filteredAndSortedFlights.length)}
              </span>
            ) : null}
            <div className="ml-auto flex items-center gap-2">
              <SortSelect
                label={term.sort}
                value={sortBy}
                onChange={(v) => setSortBy(v as SortOption)}
                options={[
                  { value: "best", label: term.sortBest },
                  { value: "cheapest", label: term.sortCheapest },
                  { value: "fastest", label: term.sortFastest },
                  { value: "earliest-departure", label: term.sortEarliestDeparture },
                  { value: "earliest-arrival", label: term.sortEarliestArrival },
                ]}
              />
            </div>
          </div>

          <p className="flex items-start gap-2 px-1 text-[11px] font-medium leading-relaxed text-slate-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden />
            <span>
              {term.transparency}
            </span>
          </p>

          {!hasQuery ? (
            <div role="status" className="flex flex-col items-center gap-2 rounded-[5px] border border-dashed border-white/15 bg-white/[0.02] px-4 py-8 text-center">
              {/* Painel próprio (vigia 21/dez 20:03): tracking
                  normal e respiro, sem palavra grudada. */}
              <p className="text-sm font-black uppercase tracking-wide text-slate-100">{term.completeSearch}</p>{" "}
              <p className="max-w-md text-xs font-medium leading-relaxed text-slate-300">{term.completeSearchDetail}</p>
            </div>
          ) : isSearching ? (
            <SkeletonRows lang={lang} />
          ) : isError ? (
            <StatePanel
              kind="error"
              title={term.errorTitle}
              detail={
                /* Never dump a raw provider/validation payload at the
                   client: short plain messages pass, anything long or
                   JSON-shaped becomes the honest generic line. */
                error instanceof Error && error.message.length <= 160 && !error.message.trimStart().startsWith("[") && !/duffel|nuitee|expedia|taap|stripe|provider|failed to|\bapi\b|\d{3}:/i.test(error.message)
                  ? error.message
                  : term.emptyDetail
              }
              onRetry={() => void refetch()}
            />
          ) : (
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-12 lg:gap-3">
              <aside className="order-2 lg:order-1 lg:col-span-3">
                <div className="rounded-[5px] border border-white/10 bg-slate-900/60 px-2.5 py-2.5 sm:px-4 lg:sticky lg:top-3">
                  {filterRail}
                </div>
              </aside>

              <main className="order-1 min-w-0 space-y-2 lg:order-2 lg:col-span-9 lg:space-y-3">
                {compareNotice ? (
                  <p role="alert" className="rounded-[5px] border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-200">
                    {compareNotice}
                  </p>
                ) : null}

                {compareIds.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-[5px] border border-white/15 bg-slate-950/70 px-3 py-2">
                    <span className="text-[11px] font-black uppercase tracking-widest text-white">
                      {term.compareTitle(compareIds.length)}
                    </span>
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
                {compareOpen && compareOffers.length > 0 ? (
                  <CompareOffers
                    offers={compareOffers}
                    lang={lang}
                    formatPrice={formatPrice}
                    onClose={() => setCompareOpen(false)}
                    onRemove={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
                    onClear={() => {
                      setCompareIds([]);
                      setCompareOpen(false);
                    }}
                  />
                ) : null}

                {flights && flights.length === 0 ? (
                  <StatePanel kind="empty" title={term.emptyTitle} detail={term.emptyDetail} onRetry={() => void refetch()} />
                ) : filteredAndSortedFlights.length === 0 ? (
                  <div className="space-y-2">
                    <StatePanel kind="empty" title={term.filteredTitle} detail={term.filteredDetail} />
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="min-h-10 rounded-[5px] border border-white/15 bg-white/5 px-4 text-[11px] font-black uppercase tracking-widest text-white hover:bg-white/10"
                    >
                      {term.clearFilters}
                    </button>
                  </div>
                ) : (
                  <>
                    {tiers.length > 0 ? (
                      <section aria-label={TIER_COPY[lang].sectionTitle} className="space-y-2">
                        <div className="px-1">
                          <h2 className="text-lg font-black tracking-tight text-white sm:text-xl">{TIER_COPY[lang].sectionTitle}</h2>
                          <p className="text-xs font-medium text-slate-400">{TIER_COPY[lang].sectionSubtitle}</p>
                        </div>
                        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                          {tiers.map((pick) => (
                            <TierCard
                              key={pick.key}
                              pick={pick}
                              lang={lang}
                              formatPrice={formatPrice}
                              onRecheck={() => void refetch()}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowAllOffers((v) => !v)}
                          aria-expanded={showAllOffers}
                          className="min-h-10 w-full rounded-[5px] border border-white/15 bg-slate-900/60 px-4 text-[11px] font-black uppercase tracking-widest text-white hover:bg-white/10 sm:w-auto"
                        >
                          {showAllOffers ? TIER_COPY[lang].showTiersOnly : TIER_COPY[lang].showAll(filteredAndSortedFlights.length)}
                        </button>
                      </section>
                    ) : null}

                    {(showAllOffers || tiers.length === 0) &&
                      (showTwoStepFlow && !selectedOutboundKey ? (
                        <div className="space-y-2">
                          {Array.from(offerMatrix!.outboundMap.entries())
                            .sort((a, b) => a[1].lowestPrice - b[1].lowestPrice)
                            .map(([key, entry]) => (
                              <article
                                key={key}
                                className="flex flex-col gap-3 rounded-[5px] border border-white/10 bg-slate-900/60 px-3 py-3 sm:px-4 lg:flex-row lg:items-center"
                              >
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <p className="text-sm font-black text-white">
                                    {entry.offer.airline}{" "}
                                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">{entry.offer.flightNumber}</span>
                                  </p>
                                  {entry.offer.slices?.[0] ? (
                                    <SliceLine slice={entry.offer.slices[0]} index={0} total={2} lang={lang} />
                                  ) : null}
                                  {entry.offer.slices?.[1] ? (
                                    <SliceLine slice={entry.offer.slices[1]} index={1} total={2} lang={lang} />
                                  ) : null}
                                  <p className="text-[11px] font-semibold text-slate-300">
                                    {term.checkedBag(sumBaggageType(entry.offer, "checked"))} · {rulesText(entry.offer, lang)}
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-end justify-between gap-3 lg:flex-col lg:items-end">
                                  <div className="text-right">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{term.outbound}</p>
                                    <p className="text-xl font-black tabular-nums leading-none text-white">{formatPrice(entry.lowestPrice)}</p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedOutboundKey(key)}
                                    className="inline-flex min-h-10 items-center gap-1.5 rounded-[5px] bg-blue-700 px-3 text-[11px] font-black uppercase tracking-widest text-white hover:bg-blue-600 focus-visible:ring-2 focus-visible:ring-white/70"
                                  >
                                    {term.select} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                                  </button>
                                </div>
                              </article>
                            ))}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {showTwoStepFlow && selectedOutboundKey ? (
                            <div className="flex flex-wrap items-center gap-2 rounded-[5px] border border-white/10 bg-slate-900/60 px-3 py-2.5 sm:px-4">
                              <span className="text-[11px] font-black uppercase tracking-widest text-white">
                                {term.outbound} ✓ · {term.return}
                              </span>
                              <button
                                type="button"
                                onClick={() => setSelectedOutboundKey(null)}
                                className="ml-auto min-h-9 rounded-[5px] border border-white/15 bg-white/5 px-3 text-[10px] font-black uppercase tracking-widest text-white hover:bg-white/10"
                              >
                                {term.clear}
                              </button>
                            </div>
                          ) : null}
                          {visibleList.map((flight, index) => (
                            <DenseOfferRow
                              key={flight.id}
                              offer={flight}
                              lang={lang}
                              formatPrice={formatPrice}
                              compareChecked={compareIds.includes(flight.id)}
                              onToggleCompare={toggleCompare}
                              expanded={expandedId === flight.id}
                              onToggleExpand={(offer) => setExpandedId((prev) => (prev === offer.id ? null : offer.id))}
                              onRecheck={() => void refetch()}
                              rowRef={(el) => {
                                if (el) rowRefs.current.set(flight.id, el);
                                else rowRefs.current.delete(flight.id);
                                if (el && index === 0) focusedIndexRef.current = 0;
                              }}
                            />
                          ))}
                          {visibleList.length === 0 ? (
                            <StatePanel kind="empty" title={term.filteredTitle} detail={term.filteredDetail} />
                          ) : null}
                        </div>
                      ))}
                  </>
                )}
              </main>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
