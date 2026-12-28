/* ────────────────────────────────────────────────────────────────────
   /hoteis — Setor Hotéis v0.1.1 (2026-12-09, PREVIEW branch only).
   Visual redesign ordered by Michel: rich hotel cards like the
   flight cards ("parecido com o voo bem bonitinho") — photo hero,
   rating badge, amenity icons, price hero on navy — not a plain
   white/black list. Senior harmony: navy/coral (coral on navy
   only), 5px radius, compact adaptive, AA contrast.
   Still LABELED SAMPLE data: no live hotel source exists yet, so
   every name/price/photo carries "(AMOSTRA)" and nothing here is a
   real tariff. TAAP is the agency/quote source of truth, NOT the
   website's: the site's real hotel data source is a separate
   decision by Michel (Duffel Stays is a candidate), with the
   packages fail-closed freshness rule.
   ──────────────────────────────────────────────────────────────────── */
import { useMemo, useState } from "react";
import PaymentForm from "@/components/PaymentForm";
import { JourneyHeader } from "@/components/JourneyHeader";
import {
  BedDouble, Bot, Car, Coffee, Dumbbell, MapPin, ShieldCheck,
  Star, UtensilsCrossed, Waves, Wifi, X,
} from "lucide-react";
import { SEO } from "@/components/SEO";
import { isPreviewOrAdminPanel } from "@/lib/previewGate";
import { CORAL, FilterChip, SortSelect, StatePanel } from "@/components/admin-terminal";
import HotelSearchForm from "@/components/HotelSearchForm";
import { LocalizedDateInput } from "@/components/LocalizedDateInput";

const NAVY = "#0B1F3A";
const NAVY_PANEL = "#10294D";

interface SampleHotel {
  id: string;
  name: string;
  stars: number;
  rating: number | null;
  area: string;
  distanceKm: number | null;
  breakfast: boolean | null;
  freeCancellation: boolean | null;
  photo: string;
  amenities: Array<"wifi" | "pool" | "gym" | "parking" | "restaurant">;
  rooms: Array<{ name: string; refundable: boolean | null; breakfast: boolean | null }>;
}

/* Local site photos only — external hotlinks proved unreliable. */
const PHOTOS = {
  hero: "/images/hero-jet-sunset.jpg",
  rio: "/images/blog/rio-de-janeiro-guide.jpg",
  carnival: "/images/blog/carnival-rio.jpg",
  brazil: "/images/blog/brazil-travel-guide.jpg",
};

const SAMPLE: SampleHotel[] = [
  { id: "s1", name: "Cartão de exemplo 1 (AMOSTRA)", stars: 4, rating: 8.7, area: "Bairro (AMOSTRA)", distanceKm: 0.8, breakfast: true, freeCancellation: true, photo: PHOTOS.rio, amenities: ["wifi", "pool", "gym", "restaurant"], rooms: [{ name: "Quarto casal (AMOSTRA)", refundable: true, breakfast: true }, { name: "Quarto casal econômico (AMOSTRA)", refundable: false, breakfast: false }] },
  { id: "s2", name: "Cartão de exemplo 2 (AMOSTRA)", stars: 5, rating: 9.1, area: "Bairro (AMOSTRA)", distanceKm: 3.2, breakfast: true, freeCancellation: null, photo: PHOTOS.carnival, amenities: ["wifi", "pool", "parking", "restaurant"], rooms: [{ name: "Quarto exemplo (AMOSTRA)", refundable: null, breakfast: true }] },
  { id: "s3", name: "Cartão de exemplo 3 (AMOSTRA)", stars: 3, rating: 7.9, area: "Bairro (AMOSTRA)", distanceKm: 1.5, breakfast: false, freeCancellation: true, photo: PHOTOS.hero, amenities: ["wifi", "parking"], rooms: [{ name: "Quarto twin (AMOSTRA)", refundable: true, breakfast: false }] },
  { id: "s4", name: "Cartão de exemplo 4 (AMOSTRA)", stars: 4, rating: null, area: "Bairro (AMOSTRA)", distanceKm: null, breakfast: null, freeCancellation: false, photo: PHOTOS.brazil, amenities: ["wifi", "pool", "gym"], rooms: [{ name: "Quarto família (AMOSTRA)", refundable: false, breakfast: null }] },
];

const AMENITY = {
  wifi: { icon: Wifi, label: "Wi-Fi" },
  pool: { icon: Waves, label: "Piscina" },
  gym: { icon: Dumbbell, label: "Academia" },
  parking: { icon: Car, label: "Estacionamento" },
  restaurant: { icon: UtensilsCrossed, label: "Restaurante" },
} as const;

type Sort = "rating" | "distance";
const yn = (v: boolean | null) => (v === null ? "confirmar" : v ? "sim" : "não");
const ratingWord = (r: number) => (r >= 9 ? "Excepcional" : r >= 8.5 ? "Excelente" : r >= 8 ? "Muito bom" : "Bom");


/* ── Duffel Stays TEST flow (preview go-live review) ──────────────
   Search → detail/rates → checkout (quote+guest) → confirmation.
   Server is fail-closed test-token-only; no live booking/payment.
   Default search = Duffel Test Hotel, Henderson Island. */
interface TestHotel { searchResultId: string; name: string; stars: number | null; reviewScore: number | null; photo: string | null; address: string | null; amenities: string[]; cheapestRate: { rateId: string | null; total: { amount: string | null; currency: string | null }; boardType: string | null; paymentType: string | null; resortFee?: { amount: string; currency: string } | null; taxesAndFeesExcluded?: { amount: string; currency: string } | null } | null }
async function postJson(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Erro ${r.status}`);
  return j;
}
const fmtMoney = (m: any) => (m?.amount ? `${m.currency ?? ""} ${m.amount}` : "confirmar");
function StaysTestFlow() {
  const [step, setStep] = useState(1);
  // Pré-preenche com o pedido vindo da MIA (vigia 18/dez 18h).
  const miaParams = (() => { try { return new URLSearchParams(window.location.search); } catch { return new URLSearchParams(); } })();
  const isoDay = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const [checkIn, setCheckIn] = useState(isoDay(miaParams.get("date")) ?? "2027-01-25");
  const [checkOut, setCheckOut] = useState(isoDay(miaParams.get("returnDate")) ?? "2027-02-01");
  const [adults, setAdults] = useState(() => { const n = parseInt(miaParams.get("guests") ?? miaParams.get("adults") ?? "", 10); return Number.isFinite(n) ? Math.max(1, Math.min(8, n)) : 2; });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<TestHotel[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [quote, setQuote] = useState<any>(null);
  const [confirmation, setConfirmation] = useState<any>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [pay, setPay] = useState<any>(null);
  const [guest, setGuest] = useState({ givenName: "", familyName: "", bornOn: "", email: "", phone: "" });
  const run = async (fn: () => Promise<void>) => { setBusy(true); setError(null); try { await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(false); } };
  const inputCls = "rounded-[5px] border border-slate-300 px-2 py-1.5 text-sm";
  return (
    <section aria-label="Fluxo de hotéis em modo teste" className="mt-3 rounded-[5px] bg-white p-3 shadow-md ring-1 ring-slate-200">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-black" style={{ color: "#0B1B3A" }}>Reserva de hotel — modo teste</h2>
        <span className="rounded-[5px] px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-white" style={{ background: CORAL }}>Teste · sem cobrança real</span>
      </div>
      <ol className="mt-2 flex flex-wrap gap-1 text-[11px] font-black uppercase tracking-widest">
        {["1 Busca", "2 Detalhe e tarifas", "3 Hóspede", "4 Pagamento", "5 Confirmação"].map((s, i) => (
          <li key={s} className="rounded-[5px] px-2 py-1" style={step === i + 1 ? { background: NAVY, color: "#fff" } : { background: "#EEF2F7", color: "#475569" }}>{s}</li>
        ))}
      </ol>
      {error && <p role="alert" className="mt-2 rounded-[5px] bg-amber-100 px-2 py-1.5 text-sm font-bold text-amber-900">{error}</p>}
      {step === 1 && (
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => {
          const j = await postJson("/api/hotels/search", { checkIn, checkOut, adults, rooms: 1, latitude: -24.38, longitude: -128.32, radiusKm: 10 });
          setResults(j.results ?? []); setProvider(j.provider ?? null); setStep(2);
        }); }}>
          <label className="text-xs font-bold text-slate-100">Destino (teste)<input className={`${inputCls} block`} value="Hotel de teste · Henderson Island" readOnly /></label>
          <label className="text-xs font-bold text-slate-100">Check-in<LocalizedDateInput className={`${inputCls} block`} value={checkIn} onChange={setCheckIn} required /></label>
          <label className="text-xs font-bold text-slate-100">Check-out<LocalizedDateInput className={`${inputCls} block`} value={checkOut} onChange={setCheckOut} required /></label>
          <label className="text-xs font-bold text-slate-100">Adultos<input type="number" min={1} max={8} className={`${inputCls} block w-20`} value={adults} onChange={(e) => setAdults(Number(e.target.value))} /></label>
          <button disabled={busy} className="rounded-[5px] px-3 py-2 text-sm font-black text-white disabled:opacity-50" style={{ background: CORAL }}>{busy ? "Buscando…" : "Buscar hotéis"}</button>
        </form>
      )}
      {step === 2 && (
        <div className="mt-3">
          {results.length === 0 && <p className="text-sm font-bold">Nenhum hotel de teste retornado para essas datas.</p>}
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {results.map((h) => (
              <li key={h.searchResultId} className="overflow-hidden rounded-[5px] ring-1 ring-slate-200">
                {h.photo && <img src={h.photo} alt={`Foto de ${h.name}`} className="h-44 w-full object-cover" />}
                <div className="p-3">
                  <h3 className="text-base font-black text-slate-900">{h.name}</h3>
                  <p className="text-xs font-semibold text-slate-600">{h.address ?? "endereço confirmar"} · {h.stars ?? "confirmar"} estrelas · nota {h.reviewScore ?? "confirmar"}</p>
                  <p className="mt-1 text-xs text-slate-600">{h.amenities.slice(0, 8).join(" · ")}</p>
                  <p className="mt-2 text-lg font-black tabular-nums" style={{ color: "#0B1B3A" }}>{fmtMoney(h.cheapestRate?.total)} <span className="text-xs font-bold text-slate-500">total da estadia (teste)</span></p>
                  {h.cheapestRate?.resortFee && <p className="mt-1 rounded-[5px] bg-amber-100 px-2 py-1 text-sm font-black text-amber-900">Taxa de resort no hotel: {fmtMoney(h.cheapestRate.resortFee)} — não incluída no total</p>}
                  {!h.cheapestRate?.resortFee && h.cheapestRate?.taxesAndFeesExcluded && <p className="mt-1 rounded-[5px] bg-amber-100 px-2 py-1 text-sm font-black text-amber-900">Taxas no hotel: {fmtMoney(h.cheapestRate.taxesAndFeesExcluded)} — não incluídas no total</p>}
                  <button disabled={busy} className="mt-2 rounded-[5px] px-3 py-2 text-sm font-black text-white disabled:opacity-50" style={{ background: CORAL }}
                    onClick={() => run(async () => { if (provider === "nuitee" && h.cheapestRate?.rateId) { setQuote({ quoteId: h.cheapestRate.rateId, accommodationName: h.name, checkIn, checkOut, total: h.cheapestRate.total }); setStep(3); } else setDetail(await postJson("/api/hotels/rates", { searchResultId: h.searchResultId })); })}>
                    Ver quartos e tarifas
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {detail && (
            <div className="mt-3 rounded-[5px] bg-slate-50 p-3">
              <h3 className="text-sm font-black" style={{ color: "#0B1B3A" }}>{detail.hotel?.name} — quartos e tarifas (teste)</h3>
              {(detail.rooms ?? []).map((room: any) => (
                <div key={room.name} className="mt-2 border-t border-slate-200 pt-2">
                  <p className="text-sm font-black text-slate-900">{room.name}{room.beds ? ` · ${room.beds}` : ""}</p>
                  {(room.rates ?? []).map((rate: any) => (
                    <p key={rate.rateId} className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-black tabular-nums">{fmtMoney(rate.total)}</span>
                      <span>{rate.boardType ?? "regime confirmar"} · {rate.paymentType ?? "pagamento confirmar"}</span>
                      <button disabled={busy} className="rounded-[5px] px-2.5 py-1.5 text-xs font-black text-white disabled:opacity-50" style={{ background: NAVY }}
                        onClick={() => run(async () => { setQuote(await postJson("/api/hotels/quote", { rateId: rate.rateId })); setStep(3); })}>
                        Escolher esta tarifa
                      </button>
                    </p>
                  ))}
                </div>
              ))}
            </div>
          )}
          <button className="mt-3 text-xs font-black underline" onClick={() => setStep(1)}>← Nova busca</button>
        </div>
      )}
      {step === 3 && quote && (
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => {
          if (provider === "nuitee") {
            const r = await fetch("/api/nuitee/hotels/prebook", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ offerId: quote.quoteId, email: guest.email, phone: guest.phone, guests: [{ givenName: guest.givenName, familyName: guest.familyName, bornOn: guest.bornOn }], totalPrice: Number(quote.total?.amount ?? 0), checkIn, checkOut, hotelData: { name: quote.accommodationName } }) });
            const j = await r.json(); if (!r.ok) throw new Error(j.error || "Pagamento indisponível no momento.");
            setPay(j); setStep(4); return;
          }
          setConfirmation(await postJson("/api/hotels/book", { quoteId: quote.quoteId, email: guest.email, phone: guest.phone,
            guests: [{ givenName: guest.givenName, familyName: guest.familyName, bornOn: guest.bornOn }] }));
          setStep(5);
        }); }}>
          <p className="w-full text-sm font-bold">{quote.accommodationName ?? "Hotel (teste)"} · {quote.checkIn} → {quote.checkOut} · <span className="tabular-nums">{fmtMoney(quote.total)}</span> (teste, sem cobrança real)</p>
          <label className="text-xs font-bold text-slate-100">Nome<input className={`${inputCls} block`} value={guest.givenName} onChange={(e) => setGuest({ ...guest, givenName: e.target.value })} required /></label>
          <label className="text-xs font-bold text-slate-100">Sobrenome<input className={`${inputCls} block`} value={guest.familyName} onChange={(e) => setGuest({ ...guest, familyName: e.target.value })} required /></label>
          <label className="text-xs font-bold text-slate-100">Nascimento<LocalizedDateInput className={`${inputCls} block`} value={guest.bornOn} onChange={(v) => setGuest({ ...guest, bornOn: v })} required /></label>
          <label className="text-xs font-bold text-slate-100">E-mail<input type="email" className={`${inputCls} block`} value={guest.email} onChange={(e) => setGuest({ ...guest, email: e.target.value })} required /></label>
          <label className="text-xs font-bold text-slate-100">Telefone<input className={`${inputCls} block`} value={guest.phone} onChange={(e) => setGuest({ ...guest, phone: e.target.value })} required /></label>
          <button disabled={busy} className="rounded-[5px] px-3 py-2 text-sm font-black text-white disabled:opacity-50" style={{ background: CORAL }}>{busy ? "Reservando…" : provider === "nuitee" ? "Continuar para pagamento" : "Confirmar reserva (teste)"}</button>
        </form>
      )}
      {step === 4 && pay && (
        <div className="mt-3"><JourneyHeader step={5} />
          <PaymentForm clientSecret={pay.clientSecret} bookingId={pay.bookingId} referenceCode={pay.referenceCode} amount={Number(quote?.total?.amount ?? 0)} currency="USD" publishableKey={pay.publishableKey}
            onPaymentConfirmed={async () => { const r = await fetch("/api/nuitee/hotels/book", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ bookingId: pay.bookingId, holder: { firstName: guest.givenName, lastName: guest.familyName, email: guest.email }, guests: [{ givenName: guest.givenName, familyName: guest.familyName }] }) }); const j = await r.json().catch(()=>({})); if (!r.ok) throw new Error(j.error || "Pagamento confirmado; confirmação pendente. Não pague de novo."); setConfirmation({ accommodationName: quote?.accommodationName, checkIn, checkOut, reference: j.hotelConfirmationNumber ?? pay.referenceCode, status: j.status, total: quote?.total }); }}
            onSuccess={() => setStep(5)} onError={(e) => setError(e)} />
        </div>
      )}
      {step === 5 && confirmation && (
        <div className="mt-3 rounded-[5px] bg-emerald-50 p-3 text-sm">
          <h3 className="text-base font-black text-emerald-900">Reserva de teste confirmada ✓</h3>
          <p className="mt-1">{confirmation.accommodationName ?? "Hotel (teste)"} · {confirmation.checkIn} → {confirmation.checkOut}</p>
          <p>Referência: <strong>{confirmation.reference ?? confirmation.bookingId}</strong> · Status: {confirmation.status ?? "confirmar"} · Total (teste): <span className="tabular-nums">{fmtMoney(confirmation.total)}</span></p>
          {confirmation.keyCollection && <p className="mt-1">Retirada de chave: {JSON.stringify(confirmation.keyCollection)}</p>}
          <button className="mt-2 text-xs font-black underline" onClick={() => { setStep(1); setConfirmation(null); setQuote(null); setDetail(null); }}>Nova busca</button>
        </div>
      )}
    </section>
  );
}

export default function Hotels() {
  const [minStars, setMinStars] = useState(0);
  const [breakfast, setBreakfast] = useState(() => { try { return new URLSearchParams(window.location.search).get("breakfast") === "1"; } catch { return false; } });
  const [freeCancel, setFreeCancel] = useState(() => { try { return new URLSearchParams(window.location.search).get("freeCancel") === "1"; } catch { return false; } });
  const [sort, setSort] = useState<Sort>("rating");
  const [compare, setCompare] = useState<string[]>([]);
  const [detail, setDetail] = useState<string | null>(null);

  const rows = useMemo(() => {
    const f = SAMPLE.filter(
      (h) => h.stars >= minStars && (!breakfast || h.breakfast) && (!freeCancel || h.freeCancellation),
    );
    // Sem preço de amostra na ordenação (27/dez/2026): número
    // inventado não ordena nem compara — só nota/distância da
    // amostra identificada, até existir fonte real de tarifa.
    return [...f].sort((a, b) =>
      sort === "rating" ? (b.rating ?? -1) - (a.rating ?? -1)
      : (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  }, [minStars, breakfast, freeCancel, sort]);

  const toggleCompare = (id: string) =>
    setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < 4 ? [...c, id] : c));

  return (
    <main className="mt-journey w-full">
      <SEO title="Hotéis" description="Hotéis na Michel's Travel — cartões de exemplo identificados como amostra; preço só o reconfirmado antes de fechar." />

      {/* Navy hero band — Senior harmony, photo + coral on navy only */}
      <header className="relative overflow-hidden" style={{ background: NAVY }}>
        <img src={PHOTOS.hero} alt="" aria-hidden
          className="absolute inset-0 h-full w-full object-cover opacity-35" />
        <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, ${NAVY} 30%, transparent 85%)` }} />
        <div className="relative mx-auto w-full max-w-6xl px-3 py-5 sm:px-4 sm:py-7">
          <div className="flex flex-wrap items-center gap-2">
            <BedDouble className="h-6 w-6 text-white" aria-hidden />
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">Hotéis</h1>
            <span className="rounded-[5px] px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-white"
              style={{ background: CORAL }}>
              Prévia · dados de amostra
            </span>
          </div>
          <p className="mt-2 max-w-xl text-sm leading-snug text-white/85">
            Estes cartões são exemplos identificados como amostra: a foto é
            ilustrativa e não é de nenhum hotel. Com dados reais, cada cartão mostrará a foto do próprio hotel,
            vinda da fonte oficial do site, com data de verificação.
          </p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-3 pb-8 sm:px-4">
        {/* Fluxo Stays de teste: só preview/admin (auditoria 15/dez/2026) — produção nunca expõe Duffel Test Hotel. */}
        <HotelSearchForm />
        {isPreviewOrAdminPanel() && <StaysTestFlow />}
        {/* Filter bar on navy */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-[5px] p-2 shadow-md" style={{ background: NAVY_PANEL }}>
          {[0, 3, 4, 5].map((s) => (
            <FilterChip key={s} active={minStars === s} onClick={() => setMinStars(s)}>
              {s === 0 ? "Todas as estrelas" : `${s}+ estrelas`}
            </FilterChip>
          ))}
          <FilterChip active={breakfast} onClick={() => setBreakfast(!breakfast)}>Café da manhã</FilterChip>
          <FilterChip active={freeCancel} onClick={() => setFreeCancel(!freeCancel)}>Cancelamento grátis</FilterChip>
          <span className="ml-auto">
            <SortSelect value={sort} onChange={(v) => setSort(v as Sort)} options={[
              { value: "rating", label: "Melhor nota" },
              { value: "distance", label: "Mais perto" },
            ]} />
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="mt-3">
            <StatePanel kind="empty" title="Nenhum hotel com esses filtros" detail="Há hotéis de amostra, mas os filtros atuais escondem todos." />
          </div>
        ) : (
          <ul className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {rows.map((h) => (
              <li key={h.id}
                className="overflow-hidden rounded-[5px] bg-white shadow-md ring-1 ring-slate-200 transition-shadow hover:shadow-xl">
                <div className="flex flex-col sm:flex-row">
                  {/* Photo hero */}
                  <div className="relative h-44 shrink-0 sm:h-auto sm:w-56" style={{ background: `linear-gradient(160deg, ${NAVY_PANEL}, ${NAVY})` }}>
                    <img src={h.photo} alt="" aria-hidden
                      className="absolute inset-0 h-full w-full object-cover" />
                    <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 to-transparent" />
                    <span className="absolute left-2 top-2 rounded-[5px] bg-black/60 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-white">
                      Foto ilustrativa — não é o hotel
                    </span>
                    <span className="absolute bottom-2 left-2 inline-flex items-center gap-0.5 rounded-[5px] px-1.5 py-0.5"
                      style={{ background: NAVY }} aria-label={`${h.stars} estrelas`}>
                      {Array.from({ length: h.stars }).map((_, i) => (
                        <Star key={i} className="h-3 w-3" style={{ color: CORAL, fill: CORAL }} aria-hidden />
                      ))}
                    </span>
                    {h.rating !== null && (
                      <span className="absolute bottom-2 right-2 rounded-[5px] px-1.5 py-0.5 text-xs font-black tabular-nums text-white"
                        style={{ background: NAVY }}>
                        {h.rating.toFixed(1).replace(".", ",")}
                      </span>
                    )}
                  </div>

                  {/* Body */}
                  <div className="flex min-w-0 flex-1 flex-col p-3">
                    <div className="flex items-start gap-2">
                      <h2 className="min-w-0 flex-1 text-base font-black leading-tight text-slate-900">{h.name}</h2>
                      {h.rating !== null && (
                        <span className="shrink-0 text-right">
                          <span className="inline-block rounded-[5px] px-1.5 py-0.5 text-xs font-black text-white" style={{ background: NAVY }}>{ratingWord(h.rating)}</span>
                          <span className="block text-[10px] uppercase tracking-widest text-slate-500">nota amostra</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                      <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: CORAL }} aria-hidden />
                      {h.area} · {h.distanceKm === null ? "distância confirmar" : `${String(h.distanceKm).replace(".", ",")} km do centro`}
                    </p>

                    <ul className="mt-2 flex flex-wrap gap-1" aria-label="Comodidades (amostra)">
                      {h.amenities.map((a) => {
                        const { icon: Icon, label } = AMENITY[a];
                        return (
                          <li key={a} className="inline-flex items-center gap-1 rounded-[5px] bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-700">
                            <Icon className="h-3.5 w-3.5" style={{ color: "#0B1B3A" }} aria-hidden /> {label}
                          </li>
                        );
                      })}
                    </ul>

                    <div className="mt-2 flex flex-wrap gap-1">
                      <span className={`inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[11px] font-black ${h.breakfast ? "bg-emerald-100 text-emerald-900" : "bg-slate-100 text-slate-600"}`}>
                        <Coffee className="h-3.5 w-3.5" aria-hidden />
                        Café da manhã: {yn(h.breakfast)}
                      </span>
                      <span className={`inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[11px] font-black ${h.freeCancellation ? "bg-emerald-100 text-emerald-900" : "bg-slate-100 text-slate-600"}`}>
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                        Cancelamento grátis: {yn(h.freeCancellation)}
                      </span>
                    </div>

                    {/* Price hero + actions */}
                    <div className="mt-auto flex flex-wrap items-end gap-2 pt-3">
                      <div className="rounded-[5px] px-2.5 py-1.5" style={{ background: NAVY }}>
                        <span className="block text-[9px] font-black uppercase tracking-widest text-white/70">
                          Total da estadia
                        </span>
                        <span className="block text-base font-black leading-tight text-white">
                          Preço a reconfirmar
                        </span>
                      </div>
                      <div className="ml-auto flex gap-1.5">
                        <button type="button" onClick={() => toggleCompare(h.id)} aria-pressed={compare.includes(h.id)}
                          className={`rounded-[5px] border px-2.5 py-2 text-xs font-black ${compare.includes(h.id) ? "text-white" : "border-slate-300 text-slate-700"}`}
                          style={compare.includes(h.id) ? { background: NAVY, borderColor: NAVY } : undefined}>
                          {compare.includes(h.id) ? "Comparando ✓" : "Comparar"}
                        </button>
                        <button type="button" onClick={() => setDetail(detail === h.id ? null : h.id)}
                          aria-expanded={detail === h.id}
                          className="rounded-[5px] px-2.5 py-2 text-xs font-black text-white"
                          style={{ background: CORAL }}>
                          Quartos e tarifas
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {detail === h.id && (
                  <div className="border-t border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                    {h.rooms.map((r) => (
                      <p key={r.name} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1">
                        <span className="inline-flex items-center gap-1 font-black text-slate-900">
                          <BedDouble className="h-3.5 w-3.5" style={{ color: "#0B1B3A" }} aria-hidden /> {r.name}
                        </span>
                        <span>Reembolsável: {yn(r.refundable)}</span>
                        <span>Café: {yn(r.breakfast)}</span>
                        <span>Check-in/out: confirmar</span>
                        <span>Taxas: confirmar</span>
                      </p>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {compare.length > 1 && (
          <section aria-label="Comparação de hotéis" className="mt-3 overflow-x-auto rounded-[5px] bg-white p-3 text-slate-100 shadow-md ring-1 ring-slate-200">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-black" style={{ color: "#0B1B3A" }}>Comparar ({compare.length}/4)</h2>
              <button type="button" onClick={() => setCompare([])} aria-label="Limpar comparação" className="ml-auto"><X className="h-4 w-4" /></button>
            </div>
            <table className="mt-2 w-full text-left text-xs tabular-nums">
              <thead><tr className="text-slate-500"><th className="py-1 pr-2">Hotel</th><th className="py-1 pr-2">Estrelas</th><th className="py-1 pr-2">Nota</th><th className="py-1 pr-2">Café</th><th className="py-1 pr-2">Cancel. grátis</th><th className="py-1">Preço</th></tr></thead>
              <tbody>
                {SAMPLE.filter((h) => compare.includes(h.id)).map((h) => (
                  <tr key={h.id} className="border-t border-slate-200">
                    <td className="py-1.5 pr-2 font-bold">{h.name}</td><td className="py-1.5 pr-2">{h.stars}</td>
                    <td className="py-1.5 pr-2">{h.rating ?? "confirmar"}</td><td className="py-1.5 pr-2">{yn(h.breakfast)}</td>
                    <td className="py-1.5 pr-2">{yn(h.freeCancellation)}</td>
                    <td className="py-1.5 font-black" style={{ color: "#0B1B3A" }}>Preço a reconfirmar</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </main>
  );
}
