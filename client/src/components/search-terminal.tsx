/* ────────────────────────────────────────────────────────────────────
   Search terminal — Phase 1 site reform (2026-12-09, preview only).
   Sector 4 (Search & Results) v0.1 + Sector 5 (Packages) presentation.
   Senior harmony as standard: compact, adaptive, every space used,
   calm clarity — same terminal language as Espaço de Vendas / panel
   (admin-terminal.tsx): navy panels, coral #FA5F52 on navy only
   (never on royal #3D4EAB), 5px radius, tabular numbers, AA contrast.
   Truth rule: a field is sourced from the existing FlightOffer shape
   or rendered "confirmar / indisponível" — never invented. Expired
   fares are struck through and cannot be chosen until rechecked.
   ──────────────────────────────────────────────────────────────────── */
import type { ReactNode } from "react";
import { Link } from "wouter";
import { format, parseISO } from "date-fns";
import {
  ArrowRight,
  Bot,
  Briefcase,
  ChevronDown,
  Luggage,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import type { FlightOffer, FlightSlice } from "@shared/schema";
import {
  formatDurationISO,
  getConnectionCities,
  offerStops,
  sumBaggageType,
} from "@/lib/flight-tiers";
import { CORAL } from "@/components/admin-terminal";

export type TermLang = "pt" | "en" | "es";

export function termLang(language: string | undefined): TermLang {
  if (language === "en" || language === "es") return language;
  return "pt";
}

export const TERM_COPY: Record<
  TermLang,
  {
    confirm: string;
    unavailable: string;
    outbound: string;
    return: string;
    leg: (n: number) => string;
    direct: string;
    oneStopIn: (city: string) => string;
    stopsIn: (count: number, cities: string) => string;
    oneStop: string;
    stops: (count: number) => string;
    carryOn: (qty: number | null) => string;
    checkedBag: (qty: number | null) => string;
    fareOnly: string;
    withCheckedBag: string;
    bagIncluded: string;
    changeAllowed: string;
    changeNotAllowed: string;
    refundAllowed: string;
    refundNotAllowed: string;
    rulesConfirm: string;
    penalty: (amount: string) => string;
    expired: string;
    expiresAt: (when: string) => string;
    recheck: string;
    details: string;
    hideDetails: string;
    select: string;
    compare: string;
    compareFull: string;
    compareTitle: (count: number) => string;
    compareHint: string;
    close: string;
    remove: string;
    clear: string;
    price: string;
    duration: string;
    stopsLabel: string;
    baggage: string;
    rules: string;
    airline: string;
    itinerary: string;
    aircraft: string;
    terminal: string;
    fareBrand: string;
    cabin: string;
    seat: string;
    seatPaid: string;
    baseFare: string;
    taxes: string;
    emissions: string;
    sectorSearch: string;
    sectorPackages: string;
    dotPlaceholder: string;
    dotLater: string;
    loading: string;
    errorTitle: string;
    retry: string;
    emptyTitle: string;
    emptyDetail: string;
    filteredTitle: string;
    filteredDetail: string;
    clearFilters: string;
    completeSearch: string;
    completeSearchDetail: string;
    keyboardHint: string;
    filters: string;
    sort: string;
    sortBest: string;
    sortCheapest: string;
    sortFastest: string;
    sortEarliestDeparture: string;
    sortEarliestArrival: string;
    allStops: string;
    nonstop: string;
    upToOneStop: string;
    twoPlusStops: string;
    checkedIncludedFilter: string;
    flexibleFilter: string;
    departureTime: string;
    anyTime: string;
    morning: string;
    afternoon: string;
    evening: string;
    night: string;
    airlines: string;
    priceRange: string;
    resultsCount: (count: number) => string;
    transparency: string;
  }
> = {
  pt: {
    confirm: "confirmar",
    unavailable: "indisponível",
    outbound: "Ida",
    return: "Volta",
    leg: (n) => `Trecho ${n}`,
    direct: "Direto",
    oneStopIn: (city) => `1 parada em ${city}`,
    stopsIn: (count, cities) => `${count} paradas em ${cities}`,
    oneStop: "1 parada",
    stops: (count) => `${count} paradas`,
    carryOn: (qty) => (qty === null ? "Mão: confirmar" : qty > 0 ? `Mão: ${qty} incluída${qty > 1 ? "s" : ""}` : "Mão: não incluída"),
    checkedBag: (qty) => (qty === null ? "Despachada: confirmar" : qty > 0 ? `Despachada: ${qty} incluída${qty > 1 ? "s" : ""}` : "Despachada: não incluída"),
    fareOnly: "Tarifa (só mão)",
    withCheckedBag: "Com mala despachada",
    bagIncluded: "mala incluída",
    changeAllowed: "Alteração permitida",
    changeNotAllowed: "Alteração não permitida",
    refundAllowed: "Reembolso permitido",
    refundNotAllowed: "Reembolso não permitido",
    rulesConfirm: "Alteração/reembolso: confirmar",
    penalty: (amount) => `multa ${amount}`,
    expired: "Tarifa expirada — reconfirmar",
    expiresAt: (when) => `Vale até ${when}`,
    recheck: "Recheck",
    details: "Detalhes",
    hideDetails: "Fechar",
    select: "Selecionar",
    compare: "Comparar",
    compareFull: "Comparação cheia (máx. 4) — remova uma opção para adicionar outra.",
    compareTitle: (count) => `Comparando ${count} opções`,
    compareHint: "Marque “Comparar” em até 4 ofertas.",
    close: "Fechar",
    remove: "Remover",
    clear: "Limpar",
    price: "Preço",
    duration: "Duração",
    stopsLabel: "Paradas",
    baggage: "Bagagem",
    rules: "Regras",
    airline: "Companhia",
    itinerary: "Itinerário",
    aircraft: "Aeronave",
    terminal: "Terminal",
    fareBrand: "Tarifa",
    cabin: "Cabine",
    seat: "Assento",
    seatPaid: "serviço pago disponível",
    baseFare: "Tarifa base",
    taxes: "Taxas",
    emissions: "Emissões",
    sectorSearch: "Setor Busca e Resultados",
    sectorPackages: "Setor Pacotes",
    dotPlaceholder: "Responsável do setor: confirmar",
    dotLater: "Dot liga/desliga entra na fase de intercalação",
    loading: "Buscando tarifas…",
    errorTitle: "Não conseguimos carregar os voos",
    retry: "Tentar de novo",
    emptyTitle: "Nenhum voo encontrado",
    emptyDetail: "Tente ajustar as datas ou os aeroportos e buscar de novo.",
    filteredTitle: "Nenhuma oferta com esses filtros",
    filteredDetail: "As ofertas existem, mas os filtros atuais escondem todas.",
    clearFilters: "Limpar filtros",
    completeSearch: "Complete a busca",
    completeSearchDetail: "Escolha origem, destino e data para ver as opções.",
    keyboardHint: "Teclas: J/K navegar · Enter detalhes · C comparar · Esc fechar",
    filters: "Filtros",
    sort: "Ordenar",
    sortBest: "Melhor custo-benefício",
    sortCheapest: "Menor preço",
    sortFastest: "Mais rápido",
    sortEarliestDeparture: "Saída mais cedo",
    sortEarliestArrival: "Chegada mais cedo",
    allStops: "Todas",
    nonstop: "Direto",
    upToOneStop: "Até 1 parada",
    twoPlusStops: "2+ paradas",
    checkedIncludedFilter: "Mala despachada incluída",
    flexibleFilter: "Alteração/reembolso",
    departureTime: "Horário de saída",
    anyTime: "Qualquer",
    morning: "Manhã",
    afternoon: "Tarde",
    evening: "Noite",
    night: "Madrugada",
    airlines: "Companhias",
    priceRange: "Preço máximo",
    resultsCount: (count) => `${count} ${count === 1 ? "opção encontrada" : "opções encontradas"}`,
    transparency: "Preços da tarifa retornada pela fonte, reconfirmados antes de fechar. Campo sem fonte aparece como “confirmar” — nada é inventado.",
  },
  en: {
    confirm: "to confirm",
    unavailable: "unavailable",
    outbound: "Departure",
    return: "Return",
    leg: (n) => `Leg ${n}`,
    direct: "Nonstop",
    oneStopIn: (city) => `1 stop in ${city}`,
    stopsIn: (count, cities) => `${count} stops in ${cities}`,
    oneStop: "1 stop",
    stops: (count) => `${count} stops`,
    carryOn: (qty) => (qty === null ? "Carry-on: to confirm" : qty > 0 ? `Carry-on: ${qty} included` : "Carry-on: not included"),
    checkedBag: (qty) => (qty === null ? "Checked: to confirm" : qty > 0 ? `Checked: ${qty} included` : "Checked: not included"),
    fareOnly: "Fare (carry-on only)",
    withCheckedBag: "With checked bag",
    bagIncluded: "bag included",
    changeAllowed: "Changes allowed",
    changeNotAllowed: "Changes not allowed",
    refundAllowed: "Refund allowed",
    refundNotAllowed: "Refund not allowed",
    rulesConfirm: "Change/refund: to confirm",
    penalty: (amount) => `penalty ${amount}`,
    expired: "Fare expired — reconfirm",
    expiresAt: (when) => `Valid until ${when}`,
    recheck: "Recheck",
    details: "Details",
    hideDetails: "Close",
    select: "Select",
    compare: "Compare",
    compareFull: "Comparison full (max 4) — remove one option to add another.",
    compareTitle: (count) => `Comparing ${count} options`,
    compareHint: "Tick “Compare” on up to 4 offers.",
    close: "Close",
    remove: "Remove",
    clear: "Clear",
    price: "Price",
    duration: "Duration",
    stopsLabel: "Stops",
    baggage: "Baggage",
    rules: "Rules",
    airline: "Airline",
    itinerary: "Itinerary",
    aircraft: "Aircraft",
    terminal: "Terminal",
    fareBrand: "Fare brand",
    cabin: "Cabin",
    seat: "Seat",
    seatPaid: "paid service available",
    baseFare: "Base fare",
    taxes: "Taxes",
    emissions: "Emissions",
    sectorSearch: "Search & Results sector",
    sectorPackages: "Packages sector",
    dotPlaceholder: "Sector owner: to confirm",
    dotLater: "Dot on/off arrives with the intercalation phase",
    loading: "Searching fares…",
    errorTitle: "We could not load flights",
    retry: "Try again",
    emptyTitle: "No flights found",
    emptyDetail: "Try adjusting the dates or airports and search again.",
    filteredTitle: "No offer matches these filters",
    filteredDetail: "Offers exist, but the current filters hide all of them.",
    clearFilters: "Clear filters",
    completeSearch: "Complete your search",
    completeSearchDetail: "Choose origin, destination and date to see options.",
    keyboardHint: "Keys: J/K navigate · Enter details · C compare · Esc close",
    filters: "Filters",
    sort: "Sort",
    sortBest: "Best value",
    sortCheapest: "Lowest price",
    sortFastest: "Fastest",
    sortEarliestDeparture: "Earliest departure",
    sortEarliestArrival: "Earliest arrival",
    allStops: "All",
    nonstop: "Nonstop",
    upToOneStop: "Up to 1 stop",
    twoPlusStops: "2+ stops",
    checkedIncludedFilter: "Checked bag included",
    flexibleFilter: "Change/refund",
    departureTime: "Departure time",
    anyTime: "Any",
    morning: "Morning",
    afternoon: "Afternoon",
    evening: "Evening",
    night: "Night",
    airlines: "Airlines",
    priceRange: "Max price",
    resultsCount: (count) => `${count} ${count === 1 ? "option found" : "options found"}`,
    transparency: "Prices are the fare returned by the source, reconfirmed before closing. A field with no source shows as “to confirm” — nothing is invented.",
  },
  es: {
    confirm: "a confirmar",
    unavailable: "no disponible",
    outbound: "Salida",
    return: "Regreso",
    leg: (n) => `Tramo ${n}`,
    direct: "Directo",
    oneStopIn: (city) => `1 escala en ${city}`,
    stopsIn: (count, cities) => `${count} escalas en ${cities}`,
    oneStop: "1 escala",
    stops: (count) => `${count} escalas`,
    carryOn: (qty) => (qty === null ? "Mano: a confirmar" : qty > 0 ? `Mano: ${qty} incluido${qty > 1 ? "s" : ""}` : "Mano: no incluido"),
    checkedBag: (qty) => (qty === null ? "Facturada: a confirmar" : qty > 0 ? `Facturada: ${qty} incluida${qty > 1 ? "s" : ""}` : "Facturada: no incluida"),
    fareOnly: "Tarifa (solo mano)",
    withCheckedBag: "Con maleta facturada",
    bagIncluded: "maleta incluida",
    changeAllowed: "Cambios permitidos",
    changeNotAllowed: "Cambios no permitidos",
    refundAllowed: "Reembolso permitido",
    refundNotAllowed: "Reembolso no permitido",
    rulesConfirm: "Cambio/reembolso: a confirmar",
    penalty: (amount) => `multa ${amount}`,
    expired: "Tarifa vencida — reconfirmar",
    expiresAt: (when) => `Válida hasta ${when}`,
    recheck: "Recheck",
    details: "Detalles",
    hideDetails: "Cerrar",
    select: "Seleccionar",
    compare: "Comparar",
    compareFull: "Comparación llena (máx. 4) — quita una opción para agregar otra.",
    compareTitle: (count) => `Comparando ${count} opciones`,
    compareHint: "Marca “Comparar” en hasta 4 ofertas.",
    close: "Cerrar",
    remove: "Quitar",
    clear: "Limpiar",
    price: "Precio",
    duration: "Duración",
    stopsLabel: "Escalas",
    baggage: "Equipaje",
    rules: "Reglas",
    airline: "Aerolínea",
    itinerary: "Itinerario",
    aircraft: "Avión",
    terminal: "Terminal",
    fareBrand: "Tarifa",
    cabin: "Cabina",
    seat: "Asiento",
    seatPaid: "servicio pago disponible",
    baseFare: "Tarifa base",
    taxes: "Impuestos",
    emissions: "Emisiones",
    sectorSearch: "Sector Búsqueda y Resultados",
    sectorPackages: "Sector Paquetes",
    dotPlaceholder: "Responsable del sector: a confirmar",
    dotLater: "El dot on/off llega en la fase de intercalación",
    loading: "Buscando tarifas…",
    errorTitle: "No pudimos cargar los vuelos",
    retry: "Intentar de nuevo",
    emptyTitle: "No se encontraron vuelos",
    emptyDetail: "Prueba ajustar las fechas o los aeropuertos y buscar de nuevo.",
    filteredTitle: "Ninguna oferta con esos filtros",
    filteredDetail: "Hay ofertas, pero los filtros actuales las ocultan todas.",
    clearFilters: "Limpiar filtros",
    completeSearch: "Completa la búsqueda",
    completeSearchDetail: "Elige origen, destino y fecha para ver las opciones.",
    keyboardHint: "Teclas: J/K navegar · Enter detalles · C comparar · Esc cerrar",
    filters: "Filtros",
    sort: "Ordenar",
    sortBest: "Mejor valor",
    sortCheapest: "Menor precio",
    sortFastest: "Más rápido",
    sortEarliestDeparture: "Salida más temprana",
    sortEarliestArrival: "Llegada más temprana",
    allStops: "Todas",
    nonstop: "Directo",
    upToOneStop: "Hasta 1 escala",
    twoPlusStops: "2+ escalas",
    checkedIncludedFilter: "Maleta facturada incluida",
    flexibleFilter: "Cambio/reembolso",
    departureTime: "Horario de salida",
    anyTime: "Cualquiera",
    morning: "Mañana",
    afternoon: "Tarde",
    evening: "Noche",
    night: "Madrugada",
    airlines: "Aerolíneas",
    priceRange: "Precio máximo",
    resultsCount: (count) => `${count} ${count === 1 ? "opción encontrada" : "opciones encontradas"}`,
    transparency: "Precios de la tarifa devuelta por la fuente, reconfirmados antes de cerrar. Un campo sin fuente aparece como “a confirmar” — nada se inventa.",
  },
};

/* ── Sourced derivations (existing FlightOffer shape only) ── */

export function isOfferExpired(offer: FlightOffer, now: number = Date.now()): boolean {
  if (!offer.expiresAt) return false;
  const t = Date.parse(offer.expiresAt);
  return !Number.isNaN(t) && t <= now;
}

/** Carry-on-only fare vs. with-checked-bag price. Checked price is the
 *  fare when a checked bag is included, fare + baggage-service amount
 *  when that service exists in the same currency, otherwise null
 *  ("confirmar") — never estimated. Same derivation Espaço de Vendas
 *  already uses for its tier message. */
export function bagPrices(offer: FlightOffer): {
  carryOnPrice: number;
  checkedPrice: number | null;
  checkedIncluded: boolean;
} {
  const checkedQty = sumBaggageType(offer, "checked");
  if (checkedQty !== null && checkedQty > 0) {
    return { carryOnPrice: offer.price, checkedPrice: offer.price, checkedIncluded: true };
  }
  const service = (offer.availableServices || []).find((s) => /bag/i.test(s.type));
  if (service && service.totalCurrency === offer.currency) {
    const amount = Number(service.totalAmount);
    if (Number.isFinite(amount)) {
      return { carryOnPrice: offer.price, checkedPrice: offer.price + amount, checkedIncluded: false };
    }
  }
  return { carryOnPrice: offer.price, checkedPrice: null, checkedIncluded: false };
}

export function fmtTime(iso: string | undefined | null): string {
  if (!iso) return "--:--";
  try {
    return format(parseISO(iso), "HH:mm");
  } catch {
    return "--:--";
  }
}

export function fmtDay(iso: string | undefined | null): string {
  if (!iso) return "";
  try {
    return format(parseISO(iso), "dd MMM");
  } catch {
    return "";
  }
}

/** +1 / +2 day offset between slice departure and arrival dates. */
export function dayOffset(slice: FlightSlice): number {
  const dep = slice.segments?.[0]?.departureTime;
  const arr = slice.segments?.[slice.segments.length - 1]?.arrivalTime;
  if (!dep || !arr) return 0;
  const d = new Date(dep);
  const a = new Date(arr);
  if (Number.isNaN(d.getTime()) || Number.isNaN(a.getTime())) return 0;
  const depDay = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const arrDay = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  return Math.round((arrDay - depDay) / 86_400_000);
}

export function stopsText(offer: FlightOffer, lang: TermLang): string {
  const copy = TERM_COPY[lang];
  const stops = offerStops(offer);
  if (stops === 0) return copy.direct;
  const cities = getConnectionCities(offer);
  if (cities.length > 0) {
    return stops === 1 ? copy.oneStopIn(cities[0]) : copy.stopsIn(stops, cities.join(" · "));
  }
  return stops === 1 ? copy.oneStop : copy.stops(stops);
}

export function rulesText(offer: FlightOffer, lang: TermLang): string {
  const copy = TERM_COPY[lang];
  const c = offer.conditions;
  if (!c || (!c.changeBeforeDeparture && !c.refundBeforeDeparture)) return copy.rulesConfirm;
  const parts: string[] = [];
  if (c.changeBeforeDeparture) {
    parts.push(c.changeBeforeDeparture.allowed ? copy.changeAllowed : copy.changeNotAllowed);
  }
  if (c.refundBeforeDeparture) {
    parts.push(c.refundBeforeDeparture.allowed ? copy.refundAllowed : copy.refundNotAllowed);
  }
  return parts.join(" · ") || copy.rulesConfirm;
}

function penaltyText(
  rule: { allowed: boolean; penaltyAmount?: string; penaltyCurrency?: string } | null | undefined,
  lang: TermLang,
): string | null {
  if (!rule?.penaltyAmount) return null;
  return TERM_COPY[lang].penalty(`${rule.penaltyCurrency || ""} ${rule.penaltyAmount}`.trim());
}

/* ── Sector hook: dot ownership placeholder (intercalation later) ── */

export function SectorHook({ sector, lang }: { sector: "search" | "packages"; lang: TermLang }) {
  const copy = TERM_COPY[lang];
  return (
    <div
      data-sector={sector}
      data-dot-owner="confirmar"
      className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[5px] border border-white/10 bg-slate-950/60 px-2.5 py-1.5 sm:gap-x-3 sm:px-3 sm:py-2"
    >
      <span className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-300">
        {sector === "search" ? copy.sectorSearch : copy.sectorPackages}
      </span>
      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300">
        <Bot className="h-3.5 w-3.5" aria-hidden />
        {copy.dotPlaceholder}
      </span>
      <button
        type="button"
        disabled
        aria-disabled="true"
        title={copy.dotLater}
        className="ml-auto inline-flex min-h-9 cursor-not-allowed items-center gap-2 rounded-[5px] border border-white/10 bg-white/5 px-3 text-[10px] font-black uppercase tracking-widest text-slate-400 opacity-70"
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: CORAL }} aria-hidden />
        Dot
      </button>
      <span className="hidden text-[10px] font-medium text-slate-400 sm:inline">{copy.dotLater}</span>
    </div>
  );
}

/* ── Dense offer row + detail ── */

export function SliceLine({ slice, index, total, lang }: { slice: FlightSlice; index: number; total: number; lang: TermLang }) {
  const copy = TERM_COPY[lang];
  const first = slice.segments?.[0];
  const last = slice.segments?.[slice.segments.length - 1];
  const offset = dayOffset(slice);
  const label = total > 2 ? copy.leg(index + 1) : index === 0 ? copy.outbound : copy.return;
  const stops = Math.max((slice.segments?.length ?? 1) - 1, 0);
  const cities = (slice.segments || [])
    .slice(0, -1)
    .map((s) => s.destinationCity || s.destinationName || s.destinationCode)
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className="w-12 shrink-0 text-[10px] font-black uppercase tracking-widest" style={{ color: CORAL }}>
        {label}
      </span>
      <span className="text-base font-black tabular-nums text-white">{fmtTime(first?.departureTime)}</span>
      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{slice.originCode || copy.confirm}</span>
      <ArrowRight className="h-3.5 w-3.5 shrink-0 self-center text-slate-400" aria-hidden />
      <span className="text-base font-black tabular-nums text-white">
        {fmtTime(last?.arrivalTime)}
        {offset > 0 ? <sup className="ml-0.5 text-[10px] font-black text-amber-300">+{offset}</sup> : null}
      </span>
      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{slice.destinationCode || copy.confirm}</span>
      <span className="text-[11px] font-semibold tabular-nums text-slate-300">
        {fmtDay(first?.departureTime)} · {formatDurationISO(slice.duration) || copy.confirm} ·{" "}
        {stops === 0 ? copy.direct : cities ? (stops === 1 ? copy.oneStopIn(cities) : copy.stopsIn(stops, cities)) : stops === 1 ? copy.oneStop : copy.stops(stops)}
      </span>
    </div>
  );
}

export function BagPriceLines({
  offer,
  lang,
  formatPrice,
  align = "right",
}: {
  offer: FlightOffer;
  lang: TermLang;
  formatPrice: (amount: number) => string;
  align?: "left" | "right";
}) {
  const copy = TERM_COPY[lang];
  const { carryOnPrice, checkedPrice, checkedIncluded } = bagPrices(offer);
  const expired = isOfferExpired(offer);
  return (
    <div className={`space-y-0.5 ${align === "left" ? "text-left" : "text-right"}`}>
      <p className={`text-xl font-black tabular-nums leading-none text-white ${expired ? "line-through opacity-60" : ""}`}>
        {formatPrice(carryOnPrice)}
      </p>
      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{copy.fareOnly}</p>
      <p className="text-[11px] font-bold tabular-nums text-slate-200">
        {copy.withCheckedBag}:{" "}
        {checkedPrice === null ? (
          <span className="text-amber-300">{copy.confirm}</span>
        ) : (
          <>
            {formatPrice(checkedPrice)}
            {checkedIncluded ? <span className="text-emerald-300"> ({copy.bagIncluded})</span> : null}
          </>
        )}
      </p>
    </div>
  );
}

export function OfferDetail({ offer, lang, formatPrice }: { offer: FlightOffer; lang: TermLang; formatPrice: (n: number) => string }) {
  const copy = TERM_COPY[lang];
  const slices = Array.isArray(offer.slices) ? offer.slices : [];
  const carryQty = sumBaggageType(offer, "carry_on");
  const checkedQty = sumBaggageType(offer, "checked");
  const seatPaid = (offer.availableServices || []).some((s) => /seat/i.test(s.type));
  const fareBrand = offer.passengers?.[0]?.fareBrandName || null;
  const cabin = offer.passengers?.[0]?.cabinClassName || offer.cabinClass || null;
  const rows: Array<[string, ReactNode]> = [
    [copy.baggage, `${copy.carryOn(carryQty)} · ${copy.checkedBag(checkedQty)}`],
    [
      copy.rules,
      <>
        {rulesText(offer, lang)}
        {penaltyText(offer.conditions?.changeBeforeDeparture, lang)
          ? ` · ${copy.changeAllowed}: ${penaltyText(offer.conditions?.changeBeforeDeparture, lang)}`
          : ""}
        {penaltyText(offer.conditions?.refundBeforeDeparture, lang)
          ? ` · ${copy.refundAllowed}: ${penaltyText(offer.conditions?.refundBeforeDeparture, lang)}`
          : ""}
      </>,
    ],
    [copy.seat, seatPaid ? copy.seatPaid : copy.confirm],
    [copy.cabin, cabin || copy.confirm],
    [copy.fareBrand, fareBrand || copy.confirm],
    [copy.aircraft, offer.aircraftType || copy.confirm],
    [
      copy.baseFare,
      offer.baseAmount ? `${offer.currency} ${offer.baseAmount}` : copy.confirm,
    ],
    [copy.taxes, offer.taxAmount ? `${offer.currency} ${offer.taxAmount}` : copy.confirm],
    [copy.emissions, offer.totalEmissionsKg ? `${offer.totalEmissionsKg} kg CO₂` : copy.unavailable],
    [
      copy.price,
      offer.expiresAt
        ? isOfferExpired(offer)
          ? copy.expired
          : copy.expiresAt(`${fmtDay(offer.expiresAt)} ${fmtTime(offer.expiresAt)}`)
        : copy.confirm,
    ],
  ];
  return (
    <div className="border-t border-white/10 bg-slate-950/50 px-3 py-3 sm:px-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">{copy.itinerary}</p>
          {slices.length === 0 ? (
            <p className="text-xs font-medium text-slate-300">
              {fmtTime(offer.departureTime)} → {fmtTime(offer.arrivalTime)} · {formatDurationISO(offer.duration) || copy.confirm} · {stopsText(offer, lang)}
            </p>
          ) : (
            slices.map((slice, si) => (
              <div key={si} className="space-y-1">
                {(slice.segments || []).map((seg, gi) => (
                  <p key={gi} className="text-xs font-medium tabular-nums text-slate-200">
                    <span className="font-black text-white">{seg.flightNumber || offer.flightNumber}</span>{" "}
                    {fmtDay(seg.departureTime)} {fmtTime(seg.departureTime)} {seg.originCode || ""} → {fmtTime(seg.arrivalTime)} {seg.destinationCode || ""}
                    {seg.destinationTerminal ? ` · ${copy.terminal} ${seg.destinationTerminal}` : ""}
                  </p>
                ))}
              </div>
            ))
          )}
          <BagPriceLines offer={offer} lang={lang} formatPrice={formatPrice} />
        </div>
        <dl className="space-y-1.5">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-3 border-b border-white/5 pb-1.5 last:border-0">
              <dt className="shrink-0 text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</dt>
              <dd className="text-right text-xs font-semibold text-slate-100">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

export interface DenseOfferRowProps {
  offer: FlightOffer;
  lang: TermLang;
  formatPrice: (amount: number) => string;
  compareChecked: boolean;
  onToggleCompare: (offer: FlightOffer) => void;
  expanded: boolean;
  onToggleExpand: (offer: FlightOffer) => void;
  onRecheck?: () => void;
  badge?: string;
  rowRef?: (el: HTMLElement | null) => void;
}

export function DenseOfferRow({
  offer,
  lang,
  formatPrice,
  compareChecked,
  onToggleCompare,
  expanded,
  onToggleExpand,
  onRecheck,
  badge,
  rowRef,
}: DenseOfferRowProps) {
  const copy = TERM_COPY[lang];
  const slices = Array.isArray(offer.slices) ? offer.slices : [];
  const expired = isOfferExpired(offer);
  const carryQty = sumBaggageType(offer, "carry_on");
  const checkedQty = sumBaggageType(offer, "checked");
  const cabin = offer.passengers?.[0]?.cabinClassName || offer.cabinClass || null;
  const fareBrand = offer.passengers?.[0]?.fareBrandName || null;
  const bookUrl = `/book/${offer.id}${typeof window !== "undefined" ? window.location.search : ""}`;
  return (
    <article
      ref={rowRef}
      tabIndex={0}
      data-offer-id={offer.id}
      aria-label={`${offer.airline} ${offer.flightNumber} ${formatPrice(offer.price)}`}
      className="overflow-hidden rounded-[5px] border border-white/10 bg-slate-900/60 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/70 hover:border-white/20"
    >
      <div className="flex flex-col gap-2 px-2.5 py-2.5 sm:px-4 lg:flex-row lg:items-center lg:gap-3 lg:py-3">
        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-300">
          <input
            type="checkbox"
            checked={compareChecked}
            onChange={() => onToggleCompare(offer)}
            aria-label={`${copy.compare}: ${offer.airline} ${offer.flightNumber}`}
            className="h-5 w-5 shrink-0 cursor-pointer rounded-[5px] accent-[#FA5F52]"
          />
          <span className="lg:sr-only">{copy.compare}</span>
        </label>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {offer.logoUrl ? (
              <img src={offer.logoUrl} alt="" className="h-6 w-6 shrink-0 rounded-[5px] bg-white/5 object-contain p-0.5" loading="lazy" />
            ) : null}
            <span className="truncate text-sm font-black text-white">{offer.airline}</span>
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">{offer.flightNumber}</span>
            {cabin ? <span className="text-[10px] font-bold uppercase tracking-widest text-slate-300">{cabin}</span> : null}
            {fareBrand ? <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{fareBrand}</span> : null}
            {badge ? (
              <span className="rounded-[5px] border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-emerald-300">
                {badge}
              </span>
            ) : null}
            {expired ? (
              <span className="rounded-[5px] border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-rose-300">
                {copy.expired}
              </span>
            ) : offer.expiresAt ? (
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                {copy.expiresAt(`${fmtDay(offer.expiresAt)} ${fmtTime(offer.expiresAt)}`)}
              </span>
            ) : null}
          </div>
          {slices.length > 0 ? (
            slices.map((slice, i) => <SliceLine key={i} slice={slice} index={i} total={slices.length} lang={lang} />)
          ) : (
            <p className="text-sm font-semibold tabular-nums text-slate-200">
              {fmtTime(offer.departureTime)} → {fmtTime(offer.arrivalTime)} · {formatDurationISO(offer.duration) || copy.confirm} · {stopsText(offer, lang)}
            </p>
          )}
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-300">
            <span className="inline-flex items-center gap-1">
              <Briefcase className="h-3.5 w-3.5 text-slate-400" aria-hidden /> {copy.carryOn(carryQty)}
            </span>
            <span className={`inline-flex items-center gap-1 ${checkedQty !== null && checkedQty > 0 ? "text-emerald-300" : checkedQty === 0 ? "text-amber-300" : ""}`}>
              <Luggage className="h-3.5 w-3.5" aria-hidden /> {copy.checkedBag(checkedQty)}
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-slate-400" aria-hidden /> {rulesText(offer, lang)}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-end justify-between gap-3 lg:flex-col lg:items-end">
          <BagPriceLines offer={offer} lang={lang} formatPrice={formatPrice} />
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => onToggleExpand(offer)}
              aria-expanded={expanded}
              className="inline-flex min-h-10 items-center gap-1 rounded-[5px] border border-white/15 bg-white/5 px-3 text-[11px] font-black uppercase tracking-widest text-white hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/70"
            >
              {expanded ? copy.hideDetails : copy.details}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {expired ? (
              <button
                type="button"
                onClick={onRecheck}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[5px] px-3 text-[11px] font-black uppercase tracking-widest text-white focus-visible:ring-2 focus-visible:ring-white/70"
                style={{ backgroundColor: "#7C2D12" }}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden /> {copy.recheck}
              </button>
            ) : (
              <Link
                href={bookUrl}
                className="inline-flex min-h-10 items-center rounded-[5px] bg-blue-700 px-3 text-[11px] font-black uppercase tracking-widest text-white hover:bg-blue-600 focus-visible:ring-2 focus-visible:ring-white/70"
              >
                {copy.select}
              </Link>
            )}
          </div>
        </div>
      </div>
      {expanded ? <OfferDetail offer={offer} lang={lang} formatPrice={formatPrice} /> : null}
    </article>
  );
}

/* ── Compare tray + table (up to 4) ── */

export function CompareOffers({
  offers,
  lang,
  formatPrice,
  onClose,
  onRemove,
  onClear,
}: {
  offers: FlightOffer[];
  lang: TermLang;
  formatPrice: (n: number) => string;
  onClose: () => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  const copy = TERM_COPY[lang];
  if (offers.length === 0) return null;
  const cell = "min-w-[150px] border-b border-white/5 px-3 py-2 align-top text-xs font-semibold text-slate-100";
  const head = "min-w-[110px] border-b border-white/5 px-3 py-2 align-top text-[10px] font-black uppercase tracking-widest text-slate-400";
  return (
    <section
      aria-label={copy.compareTitle(offers.length)}
      className="overflow-hidden rounded-[5px] border border-white/15 bg-slate-900/80"
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4">
        <h2 className="text-xs font-black uppercase tracking-widest text-white">{copy.compareTitle(offers.length)}</h2>
        <span className="text-[11px] font-medium text-slate-400">{copy.compareHint}</span>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={onClear} className="min-h-9 rounded-[5px] border border-white/15 bg-white/5 px-3 text-[10px] font-black uppercase tracking-widest text-white hover:bg-white/10">
            {copy.clear}
          </button>
          <button type="button" onClick={onClose} aria-label={copy.close} className="inline-flex min-h-9 items-center gap-1 rounded-[5px] border border-white/15 bg-white/5 px-3 text-[10px] font-black uppercase tracking-widest text-white hover:bg-white/10">
            <X className="h-3.5 w-3.5" aria-hidden /> {copy.close}
          </button>
        </div>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <tbody>
            <tr>
              <th scope="row" className={head}>{copy.airline}</th>
              {offers.map((o) => (
                <td key={o.id} className={cell}>
                  <span className="font-black text-white">{o.airline}</span>
                  <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">{o.flightNumber}</span>
                  <button type="button" onClick={() => onRemove(o.id)} className="mt-1 text-[10px] font-black uppercase tracking-widest text-rose-300 underline">
                    {copy.remove}
                  </button>
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={head}>{copy.price}</th>
              {offers.map((o) => (
                <td key={o.id} className={`${cell} tabular-nums`}>
                  <span className={isOfferExpired(o) ? "line-through opacity-60" : "font-black text-white"}>{formatPrice(o.price)}</span>
                  <span className="block text-[10px] uppercase tracking-widest text-slate-400">{copy.fareOnly}</span>
                  <span className="block">
                    {copy.withCheckedBag}:{" "}
                    {bagPrices(o).checkedPrice === null ? <span className="text-amber-300">{copy.confirm}</span> : formatPrice(bagPrices(o).checkedPrice as number)}
                  </span>
                  {isOfferExpired(o) ? <span className="block font-black uppercase tracking-widest text-rose-300">{copy.expired}</span> : null}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={head}>{copy.itinerary}</th>
              {offers.map((o) => (
                <td key={o.id} className={`${cell} tabular-nums`}>
                  {(o.slices?.length ? o.slices : []).map((s, i) => (
                    <span key={i} className="block">
                      {fmtTime(s.segments?.[0]?.departureTime)} {s.originCode} → {fmtTime(s.segments?.[s.segments.length - 1]?.arrivalTime)} {s.destinationCode}
                    </span>
                  ))}
                  {(!o.slices || o.slices.length === 0) && (
                    <span className="block">{fmtTime(o.departureTime)} → {fmtTime(o.arrivalTime)}</span>
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={head}>{copy.duration} · {copy.stopsLabel}</th>
              {offers.map((o) => (
                <td key={o.id} className={`${cell} tabular-nums`}>
                  {formatDurationISO(o.slices?.[0]?.duration || o.duration) || copy.confirm} · {stopsText(o, lang)}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={head}>{copy.baggage}</th>
              {offers.map((o) => (
                <td key={o.id} className={cell}>
                  {copy.carryOn(sumBaggageType(o, "carry_on"))}
                  <span className="block">{copy.checkedBag(sumBaggageType(o, "checked"))}</span>
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={head}>{copy.rules}</th>
              {offers.map((o) => (
                <td key={o.id} className={cell}>{rulesText(o, lang)}</td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={head}>{copy.select}</th>
              {offers.map((o) =>
                isOfferExpired(o) ? (
                  <td key={o.id} className={cell}>
                    <span className="font-black uppercase tracking-widest text-rose-300">{copy.expired}</span>
                  </td>
                ) : (
                  <td key={o.id} className={cell}>
                    <Link
                      href={`/book/${o.id}${typeof window !== "undefined" ? window.location.search : ""}`}
                      className="inline-flex min-h-10 items-center rounded-[5px] bg-blue-700 px-3 text-[11px] font-black uppercase tracking-widest text-white hover:bg-blue-600 focus-visible:ring-2 focus-visible:ring-white/70"
                    >
                      {copy.select}
                    </Link>
                  </td>
                ),
              )}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function SkeletonRows({ lang, count = 5 }: { lang: TermLang; count?: number }) {
  return (
    <div role="status" aria-label={TERM_COPY[lang].loading} className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-[104px] animate-pulse rounded-[5px] border border-white/10 bg-slate-900/60 px-4 py-3">
          <div className="h-3 w-40 rounded-[5px] bg-white/10" />
          <div className="mt-3 h-4 w-64 max-w-full rounded-[5px] bg-white/10" />
          <div className="mt-2 h-3 w-52 max-w-full rounded-[5px] bg-white/5" />
        </div>
      ))}
      <p className="text-[11px] font-black uppercase tracking-widest text-slate-400">{TERM_COPY[lang].loading}</p>
    </div>
  );
}
