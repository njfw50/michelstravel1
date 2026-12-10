/* ────────────────────────────────────────────────────────────────────
   /hoteis — Setor Hotéis v0.1 (2026-12-09, PREVIEW branch only).
   Phase 1 structuring shell: dense terminal / Senior harmony over
   LABELED SAMPLE data — no live hotel source exists yet, so every
   name/price carries "(AMOSTRA)" and nothing here is a real tariff.
   Real prices will come only from Expedia TAAP / cbagenttools with
   the packages fail-closed freshness rule. Dot do setor: disabled
   on/off placeholder until the intercalation sector.
   ──────────────────────────────────────────────────────────────────── */
import { useMemo, useState } from "react";
import { BedDouble, Bot, Coffee, MapPin, Star, X } from "lucide-react";
import { SEO } from "@/components/SEO";
import { FilterChip, SortSelect, StatePanel } from "@/components/admin-terminal";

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
  rooms: Array<{ name: string; refundable: boolean | null; breakfast: boolean | null }>;
}

const SAMPLE: SampleHotel[] = [
  { id: "s1", name: "Hotel Central (AMOSTRA)", stars: 4, rating: 8.7, area: "Centro (AMOSTRA)", distanceKm: 0.8, breakfast: true, freeCancellation: true, totalSample: 612, rooms: [{ name: "Quarto casal (AMOSTRA)", refundable: true, breakfast: true }, { name: "Quarto casal econômico (AMOSTRA)", refundable: false, breakfast: false }] },
  { id: "s2", name: "Hotel Vista Mar (AMOSTRA)", stars: 5, rating: 9.1, area: "Praia (AMOSTRA)", distanceKm: 3.2, breakfast: true, freeCancellation: null, totalSample: 980, rooms: [{ name: "Suíte vista mar (AMOSTRA)", refundable: null, breakfast: true }] },
  { id: "s3", name: "Hotel Econômico (AMOSTRA)", stars: 3, rating: 7.9, area: "Aeroporto (AMOSTRA)", distanceKm: 1.5, breakfast: false, freeCancellation: true, totalSample: 340, rooms: [{ name: "Quarto twin (AMOSTRA)", refundable: true, breakfast: false }] },
  { id: "s4", name: "Hotel Jardim (AMOSTRA)", stars: 4, rating: null, area: "Bairro alto (AMOSTRA)", distanceKm: null, breakfast: null, freeCancellation: false, totalSample: 455, rooms: [{ name: "Quarto família (AMOSTRA)", refundable: false, breakfast: null }] },
];

type Sort = "price" | "rating" | "distance";
const yn = (v: boolean | null) => (v === null ? "confirmar" : v ? "sim" : "não");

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
    <main className="mx-auto w-full max-w-6xl px-3 py-4 sm:px-4">
      <SEO title="Hotéis | Michel's Travel" description="Setor de hotéis em estruturação — prévia com dados de amostra." />
      <header className="flex flex-wrap items-center gap-2">
        <BedDouble className="h-5 w-5" aria-hidden />
        <h1 className="text-lg font-black sm:text-xl">Hotéis</h1>
        <span className="rounded-[5px] bg-amber-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-900">
          Prévia · dados de amostra
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-[5px] border px-2 py-1 text-[10px] font-bold uppercase tracking-widest opacity-70" data-dot-owner="confirmar">
          <Bot className="h-3.5 w-3.5" aria-hidden /> Dot Hotéis · em breve
          <button type="button" disabled aria-label="Acionar dot do setor Hotéis (em breve)" className="h-4 w-7 cursor-not-allowed rounded-full bg-slate-300" />
        </span>
      </header>
      <p className="mt-1 text-xs opacity-80">
        Estrutura do setor em construção. Preços reais virão só de fonte verificada (TAAP), com data de
        verificação — campo sem fonte aparece como “confirmar”.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-[5px] bg-slate-900 p-2">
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
        <StatePanel kind="empty" title="Nenhum hotel com esses filtros" detail="Há hotéis de amostra, mas os filtros atuais escondem todos." />
      ) : (
        <ul className="mt-3 divide-y rounded-[5px] border">
          {rows.map((h) => (
            <li key={h.id} className="p-2.5 sm:p-3">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-bold">{h.name}</span>
                <span className="inline-flex items-center gap-0.5 text-xs" aria-label={`${h.stars} estrelas`}>
                  {Array.from({ length: h.stars }).map((_, i) => <Star key={i} className="h-3 w-3 fill-current" aria-hidden />)}
                </span>
                <span className="text-xs">Nota: {h.rating ?? "confirmar"}</span>
                <span className="inline-flex items-center gap-1 text-xs"><MapPin className="h-3 w-3" aria-hidden />{h.area} · {h.distanceKm === null ? "distância confirmar" : `${h.distanceKm} km`}</span>
                <span className="inline-flex items-center gap-1 text-xs"><Coffee className="h-3 w-3" aria-hidden />Café: {yn(h.breakfast)}</span>
                <span className="text-xs">Cancelamento grátis: {yn(h.freeCancellation)}</span>
                <span className="ml-auto text-right">
                  <span className="block font-black tabular-nums">US$ {h.totalSample} (AMOSTRA)</span>
                  <span className="block text-[10px] uppercase tracking-widest opacity-70">total da estadia</span>
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button type="button" onClick={() => toggleCompare(h.id)} aria-pressed={compare.includes(h.id)}
                  className="rounded-[5px] border px-2 py-1 text-xs font-bold">
                  {compare.includes(h.id) ? "Comparando ✓" : "Comparar"}
                </button>
                <button type="button" onClick={() => setDetail(detail === h.id ? null : h.id)}
                  className="rounded-[5px] border px-2 py-1 text-xs font-bold">Quartos e tarifas</button>
              </div>
              {detail === h.id && (
                <div className="mt-2 rounded-[5px] bg-slate-50 p-2 text-xs dark:bg-slate-900">
                  {h.rooms.map((r) => (
                    <p key={r.name} className="flex flex-wrap gap-x-3 py-0.5">
                      <span className="font-bold">{r.name}</span>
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
        <section aria-label="Comparação de hotéis" className="mt-3 overflow-x-auto rounded-[5px] border p-2.5">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-black">Comparar ({compare.length}/4)</h2>
            <button type="button" onClick={() => setCompare([])} aria-label="Limpar comparação" className="ml-auto"><X className="h-4 w-4" /></button>
          </div>
          <table className="mt-2 w-full text-left text-xs tabular-nums">
            <thead><tr><th className="py-1 pr-2">Hotel</th><th className="py-1 pr-2">Estrelas</th><th className="py-1 pr-2">Nota</th><th className="py-1 pr-2">Café</th><th className="py-1 pr-2">Cancel. grátis</th><th className="py-1">Total (AMOSTRA)</th></tr></thead>
            <tbody>
              {SAMPLE.filter((h) => compare.includes(h.id)).map((h) => (
                <tr key={h.id} className="border-t">
                  <td className="py-1 pr-2 font-bold">{h.name}</td><td className="py-1 pr-2">{h.stars}</td>
                  <td className="py-1 pr-2">{h.rating ?? "confirmar"}</td><td className="py-1 pr-2">{yn(h.breakfast)}</td>
                  <td className="py-1 pr-2">{yn(h.freeCancellation)}</td><td className="py-1">US$ {h.totalSample}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}
