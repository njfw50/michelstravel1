import { useState, useMemo, useCallback, useEffect } from "react";
import { useLocation, useSearch, Link } from "wouter";
import { FlightSearchForm } from "@/components/FlightSearchForm";
import { FlightCard } from "@/components/FlightCard";
import FlightBaggageHighlights from "@/components/FlightBaggageHighlights";
import SeniorFlightOptionCard from "@/components/SeniorFlightOptionCard";
import { useFlightSearch, type FlightSearchQuery } from "@/hooks/use-flights";
import {
  Loader2,
  Filter,
  AlertCircle,
  Plane,
  X,
  Sun,
  Sunrise,
  Sunset,
  Moon,
  Globe,
  BarChart3,
  Armchair,
  Sparkles,
  CheckCircle2,
  Clock,
  ArrowRight,
  HeartHandshake,
  MessageCircle,
  TrendingDown,
  Info
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { enforceI18n } from "@/lib/enforceI18n";
import { SEO } from "@/components/SEO";
import { format, parseISO, isValid } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import {
  AGENCY_WHATSAPP_DISPLAY,
  buildQuoteWhatsAppHref,
  buildWhatsAppHref,
  buildWhatsAppMessage,
  generateQuoteId,
  type ContactLanguage,
  type QuoteTierKey,
} from "@/lib/contact";
import {
  formatDurationISO,
  getConnectionCities,
  offerStops,
  parseDurationToMinutes,
  selectTiers,
  type TierPick,
  type TierReason,
} from "@/lib/flight-tiers";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { FlightOffer, FlightSlice } from "@shared/schema";
import {
  buildSeniorRecommendations,
  getSeniorFlightInsight,
  type SeniorBagPreference,
  type SeniorConnectionPreference,
  type SeniorPreferences,
  type SeniorPriority,
  type SeniorTimePreference,
} from "@/lib/senior-flight";
import FlightSearchProgress from "@/components/FlightSearchProgress";

type SortOption = "cheapest" | "fastest" | "best";
type DepartureTime = "morning" | "afternoon" | "evening" | "night";

function getStopsBucket(stops: number): string {
  if (stops === 0) return "direct";
  if (stops === 1) return "1stop";
  return "2plus";
}

type TierLang = "pt" | "en" | "es";

function tierLang(language: string | undefined): TierLang {
  if (language === "en" || language === "es") return language;
  return "pt";
}

/* Textos novos do funil (NEW-STRING, Rodada 9): inline aqui por ordem
   da tarefa — os locales são de outro agente nesta rodada. */
const TIER_COPY: Record<TierLang, {
  sectionTitle: string;
  sectionSubtitle: string;
  names: Record<QuoteTierKey, string>;
  reasons: Record<TierReason, string>;
  vsCheapest: string;
  choose: string;
  bookOnline: string;
  showAll: (count: number) => string;
  showTiersOnly: string;
  notInformed: string;
  outbound: string;
  return: string;
  direct: string;
  oneStopIn: (city: string) => string;
  stopsIn: (count: number, cities: string) => string;
  oneStop: string;
  stops: (count: number) => string;
  changeAllowed: string;
  changeNotAllowed: string;
  refundAllowed: string;
  refundNotAllowed: string;
  rulesNotInformed: string;
}> = {
  pt: {
    sectionTitle: "Escolha como você quer viajar",
    sectionSubtitle: "Três opções para as mesmas datas — o preço é o da tarifa, sem surpresa.",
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
    bookOnline: "ou reservar online",
    showAll: (count) => `Ver todas as ${count} opções`,
    showTiersOnly: "Mostrar só as 3 opções",
    notInformed: "não informado",
    outbound: "Ida",
    return: "Volta",
    direct: "Direto",
    oneStopIn: (city) => `1 parada em ${city}`,
    stopsIn: (count, cities) => `${count} paradas em ${cities}`,
    oneStop: "1 parada",
    stops: (count) => `${count} paradas`,
    changeAllowed: "Alteração permitida",
    changeNotAllowed: "Alteração não permitida",
    refundAllowed: "Reembolso permitido",
    refundNotAllowed: "Reembolso não permitido",
    rulesNotInformed: "Alteração/reembolso: não informado",
  },
  en: {
    sectionTitle: "Choose how you want to travel",
    sectionSubtitle: "Three options for the same dates — the fare price, no surprises.",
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
    bookOnline: "or book online",
    showAll: (count) => `See all ${count} options`,
    showTiersOnly: "Show only the 3 options",
    notInformed: "not informed",
    outbound: "Departure",
    return: "Return",
    direct: "Nonstop",
    oneStopIn: (city) => `1 stop in ${city}`,
    stopsIn: (count, cities) => `${count} stops in ${cities}`,
    oneStop: "1 stop",
    stops: (count) => `${count} stops`,
    changeAllowed: "Changes allowed",
    changeNotAllowed: "Changes not allowed",
    refundAllowed: "Refund allowed",
    refundNotAllowed: "Refund not allowed",
    rulesNotInformed: "Change/refund: not informed",
  },
  es: {
    sectionTitle: "Elige cómo quieres viajar",
    sectionSubtitle: "Tres opciones para las mismas fechas — el precio es el de la tarifa, sin sorpresas.",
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
    bookOnline: "o reservar en línea",
    showAll: (count) => `Ver todas las ${count} opciones`,
    showTiersOnly: "Mostrar solo las 3 opciones",
    notInformed: "no informado",
    outbound: "Salida",
    return: "Regreso",
    direct: "Directo",
    oneStopIn: (city) => `1 escala en ${city}`,
    stopsIn: (count, cities) => `${count} escalas en ${cities}`,
    oneStop: "1 escala",
    stops: (count) => `${count} escalas`,
    changeAllowed: "Cambios permitidos",
    changeNotAllowed: "Cambios no permitidos",
    refundAllowed: "Reembolso permitido",
    refundNotAllowed: "Reembolso no permitido",
    rulesNotInformed: "Cambio/reembolso: no informado",
  },
};

function formatSliceTime(iso: string | undefined): string {
  if (!iso) return "--:--";
  try {
    return format(parseISO(iso), "HH:mm");
  } catch {
    return "--:--";
  }
}

function formatSliceDay(iso: string | undefined): string {
  if (!iso) return "";
  try {
    return format(parseISO(iso), "dd MMM");
  } catch {
    return "";
  }
}

function stopsText(offer: FlightOffer, copy: (typeof TIER_COPY)["pt"]): string {
  const stops = offerStops(offer);
  if (stops === 0) return copy.direct;
  const cities = getConnectionCities(offer);
  if (cities.length > 0) {
    return stops === 1 ? copy.oneStopIn(cities[0]) : copy.stopsIn(stops, cities.join(" · "));
  }
  return stops === 1 ? copy.oneStop : copy.stops(stops);
}

/** Card de uma das 3 opções do funil. O CTA principal é o WhatsApp
    com a mensagem estruturada + ID da cotação (P0-3); a reserva
    online segue disponível como link secundário. */
function TierOptionCard({
  pick,
  lang,
  quoteId,
  formatPrice,
  origin,
  destination,
  departDate,
  returnDate,
  travelers,
}: {
  pick: TierPick;
  lang: TierLang;
  quoteId: string;
  formatPrice: (amount: number) => string;
  origin: string;
  destination: string;
  departDate?: string;
  returnDate?: string;
  travelers: number;
}) {
  const copy = TIER_COPY[lang];
  const { offer } = pick;
  const slices = Array.isArray(offer.slices) ? offer.slices : [];
  const summary = `${offer.airline} · ${stopsText(offer, copy)}`;
  const whatsHref = buildQuoteWhatsAppHref(
    {
      origin,
      destination,
      departDate,
      returnDate,
      travelers,
      tier: pick.key,
      priceLabel: formatPrice(offer.price),
      flightSummary: summary,
    },
    { language: lang, quoteId },
  );
  const bookUrl = `/book/${offer.id}${typeof window !== "undefined" ? window.location.search : ""}`;
  const conditions = offer.conditions;
  const deltaLabel =
    pick.priceDelta > 0 ? `+${formatPrice(pick.priceDelta)} ${copy.vsCheapest}` : null;

  return (
    <Card className="relative overflow-hidden rounded-2xl md:rounded-[26px] border border-white/10 bg-slate-900/60 backdrop-blur-3xl shadow-xl">
      <div className="p-4 md:p-5 space-y-3.5">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <span className="inline-flex shrink-0 items-center whitespace-nowrap text-[10px] font-black uppercase tracking-[0.18em] text-white bg-blue-600 px-3.5 py-1.5 rounded-full leading-none shadow-xl">
              {copy.names[pick.key]}
            </span>
            <div className="ml-auto text-right">
              <p className="text-sm font-black text-white leading-tight">{offer.airline}</p>
              <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-slate-500">{offer.flightNumber}</p>
            </div>
          </div>
          <div>
            <p className="text-3xl md:text-4xl font-black text-white tracking-tighter leading-none">
              {formatPrice(offer.price)}
            </p>
            {deltaLabel && (
              <p className="mt-2 text-[11px] font-black uppercase tracking-widest text-amber-400">{deltaLabel}</p>
            )}
          </div>
        </div>

        {pick.reasons.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {pick.reasons.map((reason) => (
              <span key={reason} className="text-[10px] font-black uppercase tracking-widest text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-full">
                {copy.reasons[reason]}
              </span>
            ))}
          </div>
        )}

        <div className="space-y-4">
          {slices.length > 0 ? (
            slices.map((slice, index) => (
              <div key={index} className="rounded-2xl bg-white/5 border border-white/5 p-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[9px] font-black uppercase tracking-[0.3em] text-blue-400">
                    {index === 0 ? copy.outbound : copy.return}
                  </span>
                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                    {formatSliceDay(slice.segments?.[0]?.departureTime)}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-2xl font-black text-white tracking-tighter">
                    {formatSliceTime(slice.segments?.[0]?.departureTime)}
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-600 shrink-0" />
                  <span className="text-2xl font-black text-white tracking-tighter">
                    {formatSliceTime(slice.segments?.[slice.segments.length - 1]?.arrivalTime)}
                  </span>
                  <span className="ml-auto text-[10px] font-black uppercase tracking-widest text-slate-400">
                    {formatDurationISO(slice.duration) || copy.notInformed}
                  </span>
                </div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                  {slice.originCode} → {slice.destinationCode} · {stopsText({ ...offer, slices: [slice] }, copy)}
                </p>
              </div>
            ))
          ) : (
            <p className="text-xs font-medium text-slate-500">
              {formatDurationISO(offer.duration) || copy.notInformed} · {stopsText(offer, copy)}
            </p>
          )}
        </div>

        <FlightBaggageHighlights flight={offer} compact />

        <div className="space-y-1.5">
          {conditions ? (
            <>
              <p className="text-[11px] font-bold text-slate-400">
                {conditions.changeBeforeDeparture?.allowed ? copy.changeAllowed : copy.changeNotAllowed}
              </p>
              <p className="text-[11px] font-bold text-slate-400">
                {conditions.refundBeforeDeparture?.allowed ? copy.refundAllowed : copy.refundNotAllowed}
              </p>
            </>
          ) : (
            <p className="text-[11px] font-bold text-slate-500">{copy.rulesNotInformed}</p>
          )}
        </div>

        <div className="space-y-3">
          <a
            href={whatsHref}
            target="_blank"
            rel="noreferrer"
            className="flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-2xl shadow-emerald-600/20 transition-all hover:scale-[1.02] active:scale-95"
          >
            <MessageCircle className="h-5 w-5" />
            {copy.choose}
          </a>
          <Link href={bookUrl} className="block text-center text-[11px] font-black uppercase tracking-widest text-blue-400 hover:text-white transition-colors">
            {copy.bookOnline}
          </Link>
        </div>
      </div>
    </Card>
  );
}

export default function SearchResults() {
  const [, setLocation] = useLocation();
  const searchString = useSearch();
  const { t, language } = useI18n();
  const searchParams = useMemo(() => new URLSearchParams(searchString), [searchString]);

  // URL State
  const tripType = searchParams.get("tripType");
  const legsRaw = searchParams.get("legs");
  const isRoundTrip = !!searchParams.get("returnDate");

  // Memoized Helpers
  const isMultiCity = tripType === "multi-city" && !!legsRaw;

  const multiCityLegs = useMemo(() => {
    try {
      return isMultiCity ? JSON.parse(legsRaw!) : [];
    } catch {
      return [];
    }
  }, [isMultiCity, legsRaw]);

  const params: FlightSearchQuery = useMemo(() => (isMultiCity ? {
    origin: multiCityLegs[0]?.origin || "",
    destination: multiCityLegs[0]?.destination || "",
    date: multiCityLegs[0]?.date || "",
    passengers: searchParams.get("passengers") || "1",
    adults: searchParams.get("adults") || "1",
    children: searchParams.get("children") || "0",
    infants: searchParams.get("infants") || "0",
    cabinClass: searchParams.get("cabinClass") || "economy",
    tripType: "multi-city",
    legs: legsRaw || undefined,
  } : {
    origin: searchParams.get("origin") || "",
    destination: searchParams.get("destination") || "",
    date: searchParams.get("date") || "",
    passengers: searchParams.get("passengers") || "1",
    adults: searchParams.get("adults") || "1",
    children: searchParams.get("children") || "0",
    infants: searchParams.get("infants") || "0",
    cabinClass: searchParams.get("cabinClass") || "economy",
    returnDate: searchParams.get("returnDate") || undefined,
    tripType: searchParams.get("tripType") || "one-way",
  }), [isMultiCity, multiCityLegs, searchParams, legsRaw]);

  // Data Loading
  const { data: flights, isLoading, isFetching } = useFlightSearch(params);

  // Component State
  const [showAnimation, setShowAnimation] = useState(true);
  const [selectedOutboundKey, setSelectedOutboundKey] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>("cheapest");
  const [selectedStops, setSelectedStops] = useState<Set<string>>(new Set());
  const [selectedAirlines, setSelectedAirlines] = useState<Set<string>>(new Set());
  const [priceRange, setPriceRange] = useState<[number, number] | null>(null);
  const [showAllOffers, setShowAllOffers] = useState(false);

  const priceLocale = language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR";

  // Animation Control
  const searchKey = useMemo(() => JSON.stringify(params), [params]);
  useEffect(() => {
    setShowAnimation(true);
    setSelectedOutboundKey(null);
    setShowAllOffers(false);
  }, [searchKey]);

  useEffect(() => {
    if (!isLoading && !isFetching && showAnimation) {
      const timer = setTimeout(() => setShowAnimation(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [isLoading, isFetching, showAnimation]);

  const isSearching = isLoading || isFetching || showAnimation;

  // Derived Values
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
    const parseDate = (d: any) => {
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
      legs: isMultiCity ? multiCityLegs.map((l: any) => ({ ...l, date: parseDate(l.date) })) : undefined,
    };
  }, [params, isRoundTrip, isMultiCity, multiCityLegs]);

  // Common sorting logic
  const compareFlights = useCallback((a: any, b: any) => {
    switch (sortBy) {
      case "cheapest": return a.price - b.price;
      case "fastest": return parseDurationToMinutes(a.duration) - parseDurationToMinutes(b.duration);
      case "best": return (a.price * 0.6 + parseDurationToMinutes(a.duration) * 0.4) - (b.price * 0.6 + parseDurationToMinutes(b.duration) * 0.4);
      default: return 0;
    }
  }, [sortBy]);

  // Filter Logic
  const filteredAndSortedFlights = useMemo(() => {
    if (!flights) return [];
    let filtered = flights.filter((flight) => {
      if (selectedStops.size > 0 && !selectedStops.has(getStopsBucket(flight.stops))) return false;
      if (selectedAirlines.size > 0 && !selectedAirlines.has(flight.airline)) return false;
      if (priceRange && (flight.price < priceRange[0] || flight.price > priceRange[1])) return false;
      return true;
    });
    return filtered.sort(compareFlights);
  }, [flights, selectedStops, selectedAirlines, priceRange, compareFlights]);

  // P0-1: funil de 3 opções sobre a lista filtrada/ordenada.
  const tiers = useMemo(() => selectTiers(filteredAndSortedFlights), [filteredAndSortedFlights]);
  const tierLangValue = tierLang(language);
  const travelersCount = Number(params.adults || 1) + Number(params.children || 0) + Number(params.infants || 0);
  // Um ID de cotação por tier, estável durante a busca (P0-3).
  const tierQuoteIds = useMemo(() => {
    const ids: Record<string, string> = {};
    (["economica", "custo-beneficio", "conforto"] as QuoteTierKey[]).forEach((key) => {
      ids[key] = generateQuoteId();
    });
    return ids;
  }, [searchKey]);

  const getOutboundKey = useCallback((flight: any) => {
    if (!flight.slices?.[0]) return flight.id;
    return flight.slices[0].segments.map((seg: any) => `${seg.flightNumber}-${seg.departureTime}`).join("|");
  }, []);

  const offerMatrix = useMemo(() => {
    if (!isRoundTrip || !flights?.length) return null;
    const outboundMap = new Map<string, any>();
    flights.forEach(f => {
      if (!f.slices || f.slices.length < 2) return;
      const obKey = getOutboundKey(f);
      if (!outboundMap.has(obKey) || f.price < outboundMap.get(obKey).lowestPrice) {
        outboundMap.set(obKey, { slice: f.slices[0], airline: f.airline, logoUrl: f.logoUrl, lowestPrice: f.price, offer: f });
      }
    });
    return { outboundMap };
  }, [flights, isRoundTrip, getOutboundKey]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedStops.size > 0) count++;
    if (selectedAirlines.size > 0) count++;
    if (priceRange && (priceRange[0] > priceExtents.min || priceRange[1] < priceExtents.max)) count++;
    return count;
  }, [selectedStops, selectedAirlines, priceRange, priceExtents]);

  const toggleSetItem = useCallback(<T,>(setter: React.Dispatch<React.SetStateAction<Set<T>>>, item: T) => {
    setter(prev => {
      const next = new Set(prev);
      if (next.has(item)) next.delete(item); else next.add(item);
      return next;
    });
  }, []);

  const formatPrice = (amount: number) => {
    const currency = flights?.[0]?.currency || "USD";
    return new Intl.NumberFormat(priceLocale, { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);
  };

  const showTwoStepFlow = isRoundTrip && offerMatrix !== null;

  return (
    <div className="min-h-screen bg-slate-950 selection:bg-blue-500/30">
      <SEO title="Search Results | Michels Travel" path="/search" noindex={true} />
      
      {/* Background Gradients — no celular o brilho é menor para não
          ultrapassar a borda da tela (detector: cortado/painel). */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 left-1/4 w-[280px] h-[280px] md:w-[500px] md:h-[500px] bg-blue-600/10 rounded-full blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 w-[280px] h-[280px] md:w-[500px] md:h-[500px] bg-indigo-600/10 rounded-full blur-[120px]" />
      </div>

      <div className="relative z-50 w-full mb-6 md:mb-10 pt-4 md:pt-8">
        <div className="container mx-auto max-w-7xl px-2 md:px-4">
          <div className="bg-slate-900/40 backdrop-blur-3xl border border-white/10 rounded-[24px] md:rounded-[40px] shadow-2xl p-0.5 md:p-1 overflow-hidden transition-all hover:bg-slate-900/60">
            <FlightSearchForm defaultValues={defaultValues as any} isCompact={true} className="shadow-none border-none !bg-transparent" />
          </div>
        </div>
      </div>

      <div className="relative z-10 container mx-auto max-w-7xl px-4 py-4 md:py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Filters Sidebar */}
          <aside className="hidden lg:block lg:col-span-3 space-y-8">
            <div className="sticky top-[140px] bg-slate-900/60 backdrop-blur-3xl rounded-[32px] border border-white/10 p-6 shadow-2xl">
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-xs font-black uppercase tracking-[0.3em] text-white flex items-center gap-3">
                  <Filter className="h-4 w-4 text-blue-500" />
                  {t("results.filters") || "Filters"}
                </h3>
                {activeFilterCount > 0 && (
                  <button onClick={() => { setSelectedStops(new Set()); setSelectedAirlines(new Set()); setPriceRange(null); }} className="text-[10px] font-black uppercase tracking-widest text-blue-400 hover:text-white transition-colors">
                    {t("results.clear_filters")}
                  </button>
                )}
              </div>

              <div className="space-y-10">
                <div className="space-y-6">
                  <div className="flex justify-between items-center">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">{t("results.price_range")}</p>
                    <Badge variant="outline" className="bg-blue-500/10 border-blue-500/20 text-blue-400 text-[10px] font-black">{formatPrice(priceRange?.[1] || priceExtents.max)}</Badge>
                  </div>
                  <Slider 
                    min={priceExtents.min} 
                    max={priceExtents.max} 
                    value={priceRange || [priceExtents.min, priceExtents.max]} 
                    onValueChange={v => setPriceRange([v[0], v[1]])} 
                    className="!py-4"
                  />
                  <div className="flex justify-between text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">
                    <span>{formatPrice(priceRange?.[0] || priceExtents.min)}</span>
                    <span>{formatPrice(priceRange?.[1] || priceExtents.max)}</span>
                  </div>
                </div>

                <div className="space-y-6">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">{t("results.airlines_filter")}</p>
                  <div className="flex flex-col gap-4">
                    {uniqueAirlines.map(airline => (
                      <label key={airline} className="flex items-center gap-3 cursor-pointer group hover:opacity-80 transition-opacity">
                        <div className="relative flex items-center justify-center">
                           <input 
                             type="checkbox" 
                             checked={selectedAirlines.has(airline)} 
                             onChange={() => toggleSetItem(setSelectedAirlines, airline)}
                             className="peer h-6 w-6 rounded-xl border-2 border-white/5 bg-slate-950 checked:bg-blue-600 checked:border-blue-600 transition-all cursor-pointer appearance-none shadow-xl"
                           />
                           <CheckCircle2 className="absolute h-4 w-4 text-white opacity-0 peer-checked:opacity-100 pointer-events-none transition-opacity" />
                        </div>
                        <span className="text-xs font-black text-slate-300 uppercase tracking-widest truncate">{airline}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Results Main Section */}
          <main className="lg:col-span-9">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center whitespace-nowrap text-[9px] font-black uppercase tracking-[0.25em] text-blue-400 px-3.5 py-1.5 bg-blue-500/10 border border-blue-500/20 rounded-full leading-none shadow-xl shadow-blue-500/5">
                    {t("results.senior_badge")}
                  </span>
                  {flights && flights.length > 0 && activeFilterCount > 0 && (
                    <span className="flex items-center gap-2 text-[9px] font-black uppercase tracking-widest text-emerald-400 px-4 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
                       <TrendingDown className="h-3 w-3" />
                       {t("results.filter_active")}
                    </span>
                  )}
                </div>
                <h1 className="text-2xl md:text-4xl font-black text-white tracking-tighter leading-tight">
                  {filteredAndSortedFlights.length} {filteredAndSortedFlights.length === 1 ? t("results.option") : t("results.options")} {t("results.found")}
                </h1>
              </div>
              
              {!isSearching && (
                <div className="flex items-center gap-3">
                  <Sheet>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="outline" className="lg:hidden h-12 rounded-2xl border-white/10 bg-slate-900/60 text-[10px] font-black uppercase tracking-widest text-white gap-2">
                          <Filter className="h-4 w-4 text-blue-400" />
                          {t("results.filters")}
                          {activeFilterCount > 0 && <Badge className="ml-1 bg-blue-600 h-5 w-5 p-0 flex items-center justify-center rounded-full">{activeFilterCount}</Badge>}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[calc(100vw-2rem)] p-6 bg-slate-950/95 backdrop-blur-3xl border-white/10 rounded-[32px] shadow-2xl">
                         <div className="space-y-8">
                            <div className="flex justify-between items-center">
                              <h3 className="text-sm font-black uppercase tracking-widest text-white">{t("results.filters")}</h3>
                              {activeFilterCount > 0 && (
                                <button onClick={() => { setSelectedStops(new Set()); setSelectedAirlines(new Set()); setPriceRange(null); }} className="text-[10px] font-black uppercase tracking-widest text-blue-400">{t("results.clear_filters")}</button>
                              )}
                            </div>
                            <div className="space-y-6">
                              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">{t("results.price_range")}</p>
                              <Slider 
                                min={priceExtents.min} 
                                max={priceExtents.max} 
                                value={priceRange || [priceExtents.min, priceExtents.max]} 
                                onValueChange={v => setPriceRange([v[0], v[1]])} 
                              />
                              <div className="flex justify-between text-[10px] font-black text-slate-400">
                                <span>{formatPrice(priceRange?.[0] || priceExtents.min)}</span>
                                <span>{formatPrice(priceRange?.[1] || priceExtents.max)}</span>
                              </div>
                            </div>
                         </div>
                      </PopoverContent>
                    </Popover>
                  </Sheet>

                  <div className="flex items-center gap-4 bg-slate-900/60 p-1 rounded-2xl border border-white/5 shadow-2xl">
                    <select 
                      value={sortBy} 
                      onChange={e => setSortBy(e.target.value as SortOption)} 
                      className="h-10 md:h-12 rounded-xl bg-transparent px-4 md:px-6 text-[10px] font-black uppercase tracking-widest text-white focus:outline-none transition-all cursor-pointer min-w-[140px] md:min-w-[200px]"
                    >
                      <option value="cheapest" className="bg-slate-950">{t("results.sort_cheapest")}</option>
                      <option value="fastest" className="bg-slate-950">{t("results.sort_fastest")}</option>
                      <option value="best" className="bg-slate-950">{t("results.sort_best")}</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <AnimatePresence mode="wait">
              {isSearching && (
                <div className="flex flex-col items-center justify-center min-h-[600px] w-full py-32 space-y-8">
                  <div className="h-12 w-12 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
                  <p className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-500 animate-pulse">{t("results.searching")}</p>
                  <FlightSearchProgress 
                    origin={params.origin || "---"} 
                    destination={params.destination || "---"} 
                  />
                </div>
              )}
            </AnimatePresence>

            {!isSearching && (
              <div className="space-y-8">
                {/* Legal Info Card */}
                <div className="relative overflow-hidden rounded-[32px] border border-blue-500/10 bg-blue-500/5 p-6 backdrop-blur-md mb-8">
                   <div className="flex items-start gap-4">
                      <div className="h-10 w-10 rounded-2xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center shrink-0">
                         <Info className="h-5 w-5 text-blue-400" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] font-black uppercase tracking-widest text-blue-400 leading-none">{t("results.transparency_title")}</p>
                        <p className="text-xs font-medium text-slate-400 leading-relaxed">
                          {t("results.transparency_desc")}
                        </p>
                      </div>
                   </div>
                </div>

                {/* P0-1: funil de 3 opções — a apresentação única de venda. */}
                {tiers.length > 0 && (
                  <section className="mb-8 space-y-6 scroll-mt-[108px] md:scroll-mt-[124px]">
                    <div className="pt-1">
                      <h2 className="text-2xl md:text-3xl font-black text-white tracking-tight leading-tight">
                        {TIER_COPY[tierLangValue].sectionTitle}
                      </h2>
                      <p className="mt-2 text-sm font-medium text-slate-400">
                        {TIER_COPY[tierLangValue].sectionSubtitle}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {tiers.map((pick) => (
                        <TierOptionCard
                          key={pick.key}
                          pick={pick}
                          lang={tierLangValue}
                          quoteId={tierQuoteIds[pick.key]}
                          formatPrice={formatPrice}
                          origin={params.origin || ""}
                          destination={params.destination || ""}
                          departDate={params.date}
                          returnDate={params.returnDate}
                          travelers={travelersCount}
                        />
                      ))}
                    </div>
                    {filteredAndSortedFlights.length > 0 && (
                      <div className="flex justify-center">
                        <Button
                          variant="outline"
                          onClick={() => setShowAllOffers((v) => !v)}
                          className="h-12 rounded-2xl border-white/10 bg-slate-900/60 text-[10px] font-black uppercase tracking-widest text-white px-8"
                        >
                          {showAllOffers
                            ? TIER_COPY[tierLangValue].showTiersOnly
                            : TIER_COPY[tierLangValue].showAll(filteredAndSortedFlights.length)}
                        </Button>
                      </div>
                    )}
                  </section>
                )}

                {/* Lista completa: abaixo dos 3 cards, por alternância. */}
                {(showAllOffers || tiers.length === 0) && (<>
                {showTwoStepFlow && !selectedOutboundKey ? (
                  Array.from(offerMatrix!.outboundMap.entries()).map(([k, o]) => (
                    <Card 
                      key={k} 
                      className="group relative overflow-hidden rounded-[40px] border border-white/5 bg-slate-900/40 backdrop-blur-3xl shadow-2xl transition-all duration-500 hover:bg-slate-900/60 hover:-translate-y-1 cursor-pointer"
                      onClick={() => setSelectedOutboundKey(k)}
                    >
                      <div className="flex flex-col md:flex-row">
                        <div className="flex-1 p-8 md:p-10">
                          <div className="flex items-center gap-8">
                            <div className="h-20 w-20 bg-white/5 backdrop-blur-md flex items-center justify-center rounded-[24px] border border-white/10 p-4 transition-all group-hover:scale-105 shadow-xl">
                              <img src={o.logoUrl} alt={o.airline} className="h-full w-full object-contain" />
                            </div>
                             <div>
                               <p className="text-2xl font-black text-white tracking-tight leading-none">{o.airline}</p>
                               <div className="mt-4 flex items-center gap-6">
                                  <span className="text-4xl font-black text-white tracking-tighter">{format(parseISO(o.slice.segments[0].departureTime), "HH:mm")}</span>
                                  <ArrowRight className="h-5 w-5 text-slate-700" />
                                  <span className="text-4xl font-black text-white tracking-tighter">{format(parseISO(o.slice.segments[o.slice.segments.length-1].arrivalTime), "HH:mm")}</span>
                               </div>
                               <p className="mt-3 text-[10px] font-black uppercase tracking-[0.3em] text-blue-400">{o.slice.originCode} <span className="text-slate-700 mx-2">→</span> {o.slice.destinationCode}</p>
                               {/* P0-1: horários do trecho de volta já na escolha da ida. */}
                               {o.offer.slices?.[1]?.segments?.[0] && (
                                 <p className="mt-2 text-[10px] font-black uppercase tracking-[0.25em] text-slate-400">
                                   {t("results.return") || "Return"}: {formatSliceTime(o.offer.slices[1].segments[0].departureTime)} → {formatSliceTime(o.offer.slices[1].segments[o.offer.slices[1].segments.length - 1]?.arrivalTime)} · {formatSliceDay(o.offer.slices[1].segments[0].departureTime)}
                                 </p>
                               )}
                             </div>
                          </div>
                        </div>
                        <div className="w-full md:w-[280px] bg-white/5 backdrop-blur-md border-t md:border-t-0 md:border-l border-white/5 p-8 md:p-10 flex flex-col justify-center items-center md:items-end gap-6 shadow-inner">
                          <div className="text-center md:text-right">
                             <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-500">{t("results.outbound_from")}</p>
                             <p className="text-3xl md:text-4xl font-black text-white tracking-tighter leading-none mt-1.5">{formatPrice(o.lowestPrice)}</p>
                          </div>
                          <Button className="w-full h-14 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black uppercase tracking-[0.2em] text-[10px] shadow-2xl shadow-blue-600/30 transition-all hover:scale-105 active:scale-95">
                            {t("results.select_outbound")} <ArrowRight className="ml-3 h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))
                ) : showTwoStepFlow && selectedOutboundKey ? (
                  <div className="space-y-8">
                    <motion.div 
                      initial={{ opacity: 0, y: -20 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-blue-600 p-8 rounded-[40px] shadow-2xl shadow-blue-600/20 text-white flex justify-between items-center"
                    >
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-[0.4em] text-blue-200">{t("results.outbound_selected")}</p>
                        <h3 className="text-2xl md:text-3xl font-black mt-2 tracking-tight">{t("results.select_return")}</h3>
                      </div>
                      <Button variant="outline" onClick={() => setSelectedOutboundKey(null)} className="rounded-2xl border-white/20 bg-white/10 text-white hover:bg-white/20 font-black uppercase text-[10px] tracking-widest px-8 h-12 shadow-xl">{t("results.change_outbound")}</Button>
                    </motion.div>
                    {filteredAndSortedFlights.filter(f => getOutboundKey(f) === selectedOutboundKey).map(f => (
                      <FlightCard key={f.id} flight={f} />
                    ))}
                  </div>
                ) : filteredAndSortedFlights.length > 0 ? (
                  filteredAndSortedFlights.map(f => (
                    <FlightCard key={f.id} flight={f} />
                  ))
                ) : (
                  <Card className="p-6 text-center rounded-[50px] border-dashed border-2 border-white/5 bg-slate-900/20 backdrop-blur-xl md:p-24">
                    <AlertCircle className="h-16 w-16 text-slate-800 mx-auto mb-6" />
                    {/* N1 (revisão Léo v3 11/dez): o p-24 espremia o
                        conteúdo a ~166px no mobile 390 e, com o
                        overflow-wrap: break-word global, "ENCONTRADO"
                        partia ao meio ("ENCONTRAD / O"). Padding
                        responsivo + título menor no mobile + break-normal
                        (nunca partir palavra no meio) — desktop intacto. */}
                    <h3 className="break-normal text-xl font-black text-white uppercase tracking-tight md:text-2xl">{t("results.no_flights")}</h3>
                    <p className="text-sm font-medium text-slate-500 mt-2 max-w-sm mx-auto">{t("results.no_flights_desc")}</p>
                    {/* M2 (revisão Léo 11/dez): o vazio tinha só "!" e
                        nenhum próximo passo — CTA de WhatsApp com a
                        busca pré-preenchida na mensagem. */}
                    <div className="mt-8 flex flex-col items-center gap-3">
                      <a
                        href={buildWhatsAppHref(
                          buildWhatsAppMessage({
                            language: (language || "pt") as ContactLanguage,
                            topic: t("results.no_flights"),
                            details: [
                              `${params.origin || ""} → ${params.destination || ""}`,
                              params.date || "",
                              params.returnDate || "",
                            ],
                          }),
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#128C4A] px-6 text-[11px] font-black uppercase tracking-widest text-white transition-transform hover:scale-[1.02] active:scale-95"
                      >
                        <MessageCircle className="h-4 w-4" />
                        {t("results.whatsapp_cta")}
                      </a>
                      <Button variant="ghost" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="text-blue-400 font-black uppercase tracking-widest text-[10px] hover:text-white">{t("results.adjust_search")}</Button>
                    </div>
                  </Card>
                )}
                </>)}
              </div>
            )}
          </main>

        </div>
      </div>
    </div>
  );
}
