/* Formulário de busca de hotéis — Departamento de Hotéis.
   Mobile primeiro, cartões grandes (padrão Sênior), PT/EN/ES,
   border-radius 5px. Busca na base verificada (fornecedor parceiro provisório,
   frescor fail-closed); sem resultado exato, pede cotação pelo
   WhatsApp com os dados preenchidos — nunca preço inventado.
   Textos: Marcos revisa; design: Léo confere. */
import { useMemo, useState } from "react";
import { BedDouble, CalendarDays, MapPin, Search, ShieldCheck, Star, Users } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { LocalizedDateInput } from "@/components/LocalizedDateInput";
import { buildWhatsAppHref } from "@/lib/contact";
import { HOTELS_VERIFIED_AT, hotelPriceFresh, searchVerifiedHotels, type VerifiedHotel } from "@/lib/hotels";

const NAVY = "#0B1F3A"; const CORAL = "#E4572E";
const L = {
  pt: { title: "Buscar hotel", dest: "Para onde você vai?", destPh: "Cidade ou destino", checkIn: "Entrada", checkOut: "Saída", guests: "Hóspedes", rooms: "Quartos", search: "Buscar hotéis", nights: "noites", total: "Total da estadia", verified: "Verificado pela Michel's Travel em", reconfirm: "Preço a reconfirmar", none: "Nenhum hotel verificado para essa busca ainda.", quote: "Pedir cotação deste hotel", quoteSearch: "Pedir cotação com esses dados", stars: "estrelas", reviews: "avaliações", errDates: "A saída precisa ser depois da entrada." },
  en: { title: "Search hotels", dest: "Where are you going?", destPh: "City or destination", checkIn: "Check-in", checkOut: "Check-out", guests: "Guests", rooms: "Rooms", search: "Search hotels", nights: "nights", total: "Total for stay", verified: "Verified by Michel's Travel on", reconfirm: "Price to reconfirm", none: "No verified hotel for this search yet.", quote: "Request a quote for this hotel", quoteSearch: "Request a quote with these details", stars: "stars", reviews: "reviews", errDates: "Check-out must be after check-in." },
  es: { title: "Buscar hotel", dest: "¿A dónde vas?", destPh: "Ciudad o destino", checkIn: "Entrada", checkOut: "Salida", guests: "Huéspedes", rooms: "Habitaciones", search: "Buscar hoteles", nights: "noches", total: "Total de la estadía", verified: "Verificado por Michel's Travel el", reconfirm: "Precio a reconfirmar", none: "Ningún hotel verificado para esta búsqueda todavía.", quote: "Pedir cotización de este hotel", quoteSearch: "Pedir cotización con estos datos", stars: "estrellas", reviews: "reseñas", errDates: "La salida debe ser después de la entrada." },
} as const;
type Lang = keyof typeof L;
const inputCls = "block w-full rounded-[5px] border border-slate-300 bg-white px-3 py-3 text-base font-semibold text-slate-900";
const labelCls = "block text-sm font-black";
const fmtDate = (iso: string, lang: Lang) => new Date(`${iso}T12:00:00`).toLocaleDateString(lang === "pt" ? "pt-BR" : lang === "es" ? "es" : "en-US", { day: "numeric", month: "short", year: "numeric" });

export default function HotelSearchForm() {
  const { language } = useI18n();
  const lang: Lang = language === "en" || language === "es" ? language : "pt";
  const t = L[lang];
  const [destination, setDestination] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState(2);
  const [rooms, setRooms] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const results: VerifiedHotel[] = useMemo(
    () => (submitted ? searchVerifiedHotels({ destination, checkIn, checkOut, guests, rooms }) : []),
    [submitted, destination, checkIn, checkOut, guests, rooms]);
  const quoteHref = (h?: VerifiedHotel) => buildWhatsAppHref(
    h ? `${t.quote}: ${h.name} (${h.destination}) ${h.checkIn} → ${h.checkOut}, ${guests} ${t.guests.toLowerCase()}, ${rooms} ${t.rooms.toLowerCase()}`
      : `${t.quoteSearch}: ${destination || "-"} ${checkIn} → ${checkOut}, ${guests} ${t.guests.toLowerCase()}, ${rooms} ${t.rooms.toLowerCase()}`);
  return (
    <section aria-label={t.title} className="mt-3 rounded-[5px] bg-white p-3 shadow-md ring-1 ring-slate-200 sm:p-4">
      <h2 className="flex items-center gap-2 text-lg font-black" style={{ color: NAVY }}>
        <BedDouble className="h-6 w-6" style={{ color: CORAL }} aria-hidden /> {t.title}
      </h2>
      <form className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] lg:items-end"
        onSubmit={(e) => { e.preventDefault();
          if (checkIn && checkOut && checkOut <= checkIn) { setError(t.errDates); setSubmitted(false); return; }
          setError(null); setSubmitted(true); }}>
        <label className={labelCls} style={{ color: NAVY }}>{t.dest}
          <span className="relative mt-1 block">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" style={{ color: CORAL }} aria-hidden />
            <input className={`${inputCls} pl-10`} value={destination} onChange={(e) => setDestination(e.target.value)}
              placeholder={t.destPh} list="hotel-destinations" autoComplete="off" />
          </span>
          <datalist id="hotel-destinations"><option value="Porto" /><option value="Orlando" /><option value="Lisboa" /><option value="Tel Aviv" /></datalist>
        </label>
        <label className={labelCls} style={{ color: NAVY }}>{t.checkIn}
          <LocalizedDateInput className={`${inputCls} mt-1`} value={checkIn} onChange={setCheckIn} /></label>
        <label className={labelCls} style={{ color: NAVY }}>{t.checkOut}
          <LocalizedDateInput className={`${inputCls} mt-1`} value={checkOut} min={checkIn || undefined} onChange={setCheckOut} /></label>
        <label className={labelCls} style={{ color: NAVY }}>{t.guests}
          <select className={`${inputCls} mt-1`} value={guests} onChange={(e) => setGuests(Number(e.target.value))}>
            {[1,2,3,4,5,6].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <label className={labelCls} style={{ color: NAVY }}>{t.rooms}
          <select className={`${inputCls} mt-1`} value={rooms} onChange={(e) => setRooms(Number(e.target.value))}>
            {[1,2,3,4].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <button type="submit" className="flex items-center justify-center gap-2 rounded-[5px] px-5 py-3 text-base font-black text-white" style={{ background: CORAL }}>
          <Search className="h-5 w-5" aria-hidden /> {t.search}</button>
      </form>
      {error && <p role="alert" className="mt-2 rounded-[5px] bg-amber-100 px-3 py-2 text-sm font-bold text-amber-900">{error}</p>}
      {submitted && !error && (
        results.length === 0
          ? <div className="mt-3 rounded-[5px] bg-slate-50 p-3">
              <p className="text-sm font-bold text-slate-800">{t.none}</p>
              <a href={quoteHref()} target="_blank" rel="noreferrer" className="mt-2 inline-block rounded-[5px] px-4 py-2.5 text-sm font-black text-white" style={{ background: NAVY }}>{t.quoteSearch}</a>
            </div>
          : <ul className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
              {results.map((h) => (
                <li key={h.id} className="rounded-[5px] ring-1 ring-slate-200 p-3">
                  <h3 className="text-base font-black leading-tight text-slate-900">{h.name}</h3>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs font-semibold text-slate-600">
                    <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" style={{ color: CORAL }} aria-hidden />{h.destination}</span>
                    {h.stars !== null && <span className="inline-flex items-center gap-0.5" aria-label={`${h.stars} ${t.stars}`}>{Array.from({ length: h.stars }).map((_, i) => <Star key={i} className="h-3 w-3" style={{ color: CORAL, fill: CORAL }} aria-hidden />)}</span>}
                    <span>{h.rating.toFixed(1).replace(".", ",")} · {h.reviews.toLocaleString()} {t.reviews}</span>
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs font-semibold text-slate-600">
                    <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" aria-hidden />{fmtDate(h.checkIn, lang)} → {fmtDate(h.checkOut, lang)} · {h.nights} {t.nights}</span>
                    <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden />{h.guests} {t.guests.toLowerCase()}</span>
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-emerald-900">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden />{h.cancellationNote[lang]}</p>
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    <div className="rounded-[5px] px-2.5 py-1.5" style={{ background: NAVY }}>
                      <span className="block text-[9px] font-black uppercase tracking-widest text-white/70">{hotelPriceFresh(h) ? t.total : t.reconfirm}</span>
                      {hotelPriceFresh(h) && <span className="block text-xl font-black leading-none tabular-nums text-white">US$ {h.total.toLocaleString()}</span>}
                    </div>
                    <a href={quoteHref(h)} target="_blank" rel="noreferrer" className="ml-auto rounded-[5px] px-3 py-2.5 text-sm font-black text-white" style={{ background: CORAL }}>{t.quote}</a>
                  </div>
                  <p className="mt-1.5 text-[11px] font-semibold text-slate-500">{t.verified} {fmtDate(HOTELS_VERIFIED_AT.slice(0, 10), lang)}</p>
                </li>))}
            </ul>)}
    </section>
  );
}
