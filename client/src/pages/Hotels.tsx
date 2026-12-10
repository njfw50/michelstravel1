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
   Dot do setor: disabled on/off placeholder until intercalation.
   ──────────────────────────────────────────────────────────────────── */
import { useMemo, useState } from "react";
import {
  BedDouble, Bot, Car, Coffee, Dumbbell, MapPin, ShieldCheck,
  Star, UtensilsCrossed, Waves, Wifi, X,
} from "lucide-react";
import { SEO } from "@/components/SEO";
import { CORAL, FilterChip, SortSelect, StatePanel } from "@/components/admin-terminal";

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
  totalSample: number;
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
  { id: "s1", name: "Cartão de exemplo 1 (AMOSTRA)", stars: 4, rating: 8.7, area: "Bairro (AMOSTRA)", distanceKm: 0.8, breakfast: true, freeCancellation: true, totalSample: 612, photo: PHOTOS.rio, amenities: ["wifi", "pool", "gym", "restaurant"], rooms: [{ name: "Quarto casal (AMOSTRA)", refundable: true, breakfast: true }, { name: "Quarto casal econômico (AMOSTRA)", refundable: false, breakfast: false }] },
  { id: "s2", name: "Cartão de exemplo 2 (AMOSTRA)", stars: 5, rating: 9.1, area: "Bairro (AMOSTRA)", distanceKm: 3.2, breakfast: true, freeCancellation: null, totalSample: 980, photo: PHOTOS.carnival, amenities: ["wifi", "pool", "parking", "restaurant"], rooms: [{ name: "Quarto exemplo (AMOSTRA)", refundable: null, breakfast: true }] },
  { id: "s3", name: "Cartão de exemplo 3 (AMOSTRA)", stars: 3, rating: 7.9, area: "Bairro (AMOSTRA)", distanceKm: 1.5, breakfast: false, freeCancellation: true, totalSample: 340, photo: PHOTOS.hero, amenities: ["wifi", "parking"], rooms: [{ name: "Quarto twin (AMOSTRA)", refundable: true, breakfast: false }] },
  { id: "s4", name: "Cartão de exemplo 4 (AMOSTRA)", stars: 4, rating: null, area: "Bairro (AMOSTRA)", distanceKm: null, breakfast: null, freeCancellation: false, totalSample: 455, photo: PHOTOS.brazil, amenities: ["wifi", "pool", "gym"], rooms: [{ name: "Quarto família (AMOSTRA)", refundable: false, breakfast: null }] },
];

const AMENITY = {
  wifi: { icon: Wifi, label: "Wi-Fi" },
  pool: { icon: Waves, label: "Piscina" },
  gym: { icon: Dumbbell, label: "Academia" },
  parking: { icon: Car, label: "Estacionamento" },
  restaurant: { icon: UtensilsCrossed, label: "Restaurante" },
} as const;

type Sort = "price" | "rating" | "distance";
const yn = (v: boolean | null) => (v === null ? "confirmar" : v ? "sim" : "não");
const ratingWord = (r: number) => (r >= 9 ? "Excepcional" : r >= 8.5 ? "Excelente" : r >= 8 ? "Muito bom" : "Bom");

export default function Hotels() {
  const [minStars, setMinStars] = useState(0);
  const [breakfast, setBreakfast] = useState(false);
  const [freeCancel, setFreeCancel] = useState(false);
  const [sort, setSort] = useState<Sort>("price");
  const [compare, setCompare] = useState<string[]>([]);
  const [detail, setDetail] = useState<string | null>(null);

  const rows = useMemo(() => {
    const f = SAMPLE.filter(
      (h) => h.stars >= minStars && (!breakfast || h.breakfast) && (!freeCancel || h.freeCancellation),
    );
    return [...f].sort((a, b) =>
      sort === "price" ? a.totalSample - b.totalSample
      : sort === "rating" ? (b.rating ?? -1) - (a.rating ?? -1)
      : (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  }, [minStars, breakfast, freeCancel, sort]);

  const toggleCompare = (id: string) =>
    setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < 4 ? [...c, id] : c));

  return (
    <main className="w-full" style={{ background: "linear-gradient(180deg,#E8EEF6 0%,#F4F7FB 320px,#F4F7FB 100%)" }}>
      <SEO title="Hotéis | Michel's Travel" description="Setor de hotéis em estruturação — prévia com dados de amostra." />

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
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-[5px] border border-white/30 px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-white/90" data-dot-owner="confirmar">
              <Bot className="h-3.5 w-3.5" aria-hidden /> Dot Hotéis · em breve
              <button type="button" disabled aria-label="Acionar dot do setor Hotéis (em breve)" className="h-4 w-7 cursor-not-allowed rounded-full bg-white/30" />
            </span>
          </div>
          <p className="mt-2 max-w-xl text-sm leading-snug text-white/85">
            Estrutura do setor em construção, com o mesmo capricho dos voos. Estes cartões são exemplos: a foto é
            ilustrativa e não é de nenhum hotel. Com dados reais, cada cartão mostrará a foto do próprio hotel,
            vinda da fonte oficial do site, com data de verificação — campo sem fonte aparece como “confirmar”.
          </p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-3 pb-8 sm:px-4">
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
              { value: "price", label: "Menor preço total" },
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
                          <span className="block text-xs font-black" style={{ color: NAVY }}>{ratingWord(h.rating)}</span>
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
                            <Icon className="h-3.5 w-3.5" style={{ color: NAVY }} aria-hidden /> {label}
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
                          Total da estadia (AMOSTRA)
                        </span>
                        <span className="block text-xl font-black leading-none tabular-nums text-white">
                          US$ {h.totalSample}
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
                  <div className="border-t border-slate-200 bg-slate-50 p-3 text-xs">
                    {h.rooms.map((r) => (
                      <p key={r.name} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1">
                        <span className="inline-flex items-center gap-1 font-black text-slate-900">
                          <BedDouble className="h-3.5 w-3.5" style={{ color: NAVY }} aria-hidden /> {r.name}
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
          <section aria-label="Comparação de hotéis" className="mt-3 overflow-x-auto rounded-[5px] bg-white p-3 shadow-md ring-1 ring-slate-200">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-black" style={{ color: NAVY }}>Comparar ({compare.length}/4)</h2>
              <button type="button" onClick={() => setCompare([])} aria-label="Limpar comparação" className="ml-auto"><X className="h-4 w-4" /></button>
            </div>
            <table className="mt-2 w-full text-left text-xs tabular-nums">
              <thead><tr className="text-slate-500"><th className="py-1 pr-2">Hotel</th><th className="py-1 pr-2">Estrelas</th><th className="py-1 pr-2">Nota</th><th className="py-1 pr-2">Café</th><th className="py-1 pr-2">Cancel. grátis</th><th className="py-1">Total (AMOSTRA)</th></tr></thead>
              <tbody>
                {SAMPLE.filter((h) => compare.includes(h.id)).map((h) => (
                  <tr key={h.id} className="border-t border-slate-200">
                    <td className="py-1.5 pr-2 font-bold">{h.name}</td><td className="py-1.5 pr-2">{h.stars}</td>
                    <td className="py-1.5 pr-2">{h.rating ?? "confirmar"}</td><td className="py-1.5 pr-2">{yn(h.breakfast)}</td>
                    <td className="py-1.5 pr-2">{yn(h.freeCancellation)}</td>
                    <td className="py-1.5 font-black" style={{ color: NAVY }}>US$ {h.totalSample}</td>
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
