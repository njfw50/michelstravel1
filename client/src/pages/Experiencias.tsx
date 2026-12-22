// P6 (presidente 21/dez/2026 23:07): página nova /experiencias no estilo
// único (raiz mt-journey, MIA fixa pelo Layout/App, PT/EN/ES). Fail-closed:
// sem provedor ligado mostra indisponível honesto, nunca preço inventado.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, MapPin, Search, Star } from "lucide-react";
import { SEO } from "@/components/SEO";
import { JourneyHeader } from "@/components/JourneyHeader";
import { useI18n } from "@/lib/i18n";
import PaymentForm from "@/components/PaymentForm";

export default function Experiencias() {
  const { t, language } = useI18n();
  const [q, setQ] = useState(""); const [submitted, setSubmitted] = useState("");
  const [selected, setSelected] = useState<any>(null);
  const [email, setEmail] = useState(""); const [pay, setPay] = useState<any>(null);
  const [error, setError] = useState<string | null>(null); const [done, setDone] = useState<string | null>(null);
  const { data, isLoading, isError } = useQuery<any>({
    queryKey: ["/api/experiencias", submitted, language],
    queryFn: async () => { const r = await fetch(`/api/experiencias?q=${encodeURIComponent(submitted)}&language=${language}`); if (!r.ok) throw new Error("unavailable"); return r.json(); },
    retry: false,
  });
  const list = data?.experiences ?? [];
  async function startPrebook() {
    setError(null);
    try {
      const r = await fetch(`/api/experiencias/${encodeURIComponent(selected.id)}/prebook`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ email, totalPrice: selected.price ?? 0, experienceData: selected, selection: {}, participants: [] }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || t("experiencias.unavailable"));
      setPay(j);
    } catch (e: any) { setError(e?.message || t("experiencias.unavailable")); }
  }
  return (
    <div className="mt-journey min-h-screen w-full">
      <SEO title={t("experiencias.title")} description={t("experiencias.subtitle")} path="/experiencias" />
      <div className="mx-auto w-full max-w-6xl px-3 py-8 sm:px-4">
        <div className="mb-6"><JourneyHeader step={pay ? 5 : 3} /></div>
        <h1 className="text-3xl font-black text-white">{t("experiencias.title")}</h1>
        <p className="mt-2 text-slate-300">{t("experiencias.subtitle")}</p>
        {done ? <div className="mt-8 rounded-[5px] border border-emerald-400/30 bg-emerald-400/10 p-6 font-bold text-emerald-100">{done}</div>
        : pay ? (
          <div className="mt-8 max-w-2xl">
            {pay.expiresAt && <p className="mb-4 font-bold text-amber-200">{t("experiencias.hold")}</p>}
            <PaymentForm clientSecret={pay.clientSecret} bookingId={pay.bookingId} referenceCode={pay.referenceCode} amount={selected?.price ?? 0} currency="USD" publishableKey={pay.publishableKey}
              onPaymentConfirmed={async () => { const r = await fetch("/api/experiencias/book", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ bookingId: pay.bookingId }) }); if (!r.ok) throw new Error(t("experiencias.pending")); }}
              onSuccess={() => setDone(`${t("experiencias.confirmed")} ${pay.referenceCode}`)} onError={setError} />
            {error && <p className="mt-4 font-bold text-red-300">{error}</p>}
          </div>
        ) : (<>
          <form className="mt-6 flex gap-2" onSubmit={(e) => { e.preventDefault(); setSubmitted(q); }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("experiencias.search_placeholder")} className="min-w-0 flex-1 rounded-[5px] border border-white/15 bg-slate-950/80 px-4 py-3 text-white" />
            <button className="inline-flex items-center gap-2 rounded-[5px] bg-[#ff7f50] px-5 py-3 font-black uppercase tracking-widest text-slate-950"><Search className="h-4 w-4" />{t("experiencias.search")}</button>
          </form>
          {isLoading ? <div className="mt-10 flex items-center gap-3 text-slate-200"><Loader2 className="h-5 w-5 animate-spin" />{t("experiencias.loading")}</div>
          : isError ? <div className="mt-10 rounded-[5px] border border-amber-400/30 bg-amber-400/10 p-6 font-bold text-amber-100">{t("experiencias.unavailable")}</div>
          : !list.length ? <div className="mt-10 rounded-[5px] border border-white/10 bg-white/5 p-6 text-slate-200">{t("experiencias.empty")}</div>
          : <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map((x: any) => (
              <article key={x.id} className="overflow-hidden rounded-[5px] border border-white/10 bg-slate-950/80">
                {x.photo && <img src={x.photo} alt="" className="h-44 w-full object-cover" />}
                <div className="p-5">
                  <h2 className="font-black text-white">{x.name}</h2>
                  {x.rating != null && <p className="mt-1 inline-flex items-center gap-1 text-amber-300"><Star className="h-4 w-4" />{x.rating}</p>}
                  {x.description && <p className="mt-2 line-clamp-3 text-sm text-slate-300">{x.description}</p>}
                  <p className="mt-4 text-xl font-black text-white">{x.price != null ? `US$ ${Number(x.price).toFixed(2)}` : t("experiencias.price_confirm")}</p>
                  <button onClick={() => setSelected(x)} className="mt-4 w-full rounded-[5px] bg-[#ff7f50] px-4 py-3 font-black uppercase tracking-widest text-slate-950">{t("experiencias.select")}</button>
                </div>
              </article>))}</div>}
          {selected && <div className="mt-8 max-w-2xl rounded-[5px] border border-white/10 bg-slate-950/80 p-6">
            <h2 className="inline-flex items-center gap-2 font-black text-white"><MapPin className="h-5 w-5" />{selected.name}</h2>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("experiencias.email")} className="mt-4 w-full rounded-[5px] border border-white/15 bg-slate-950 px-4 py-3 text-white" />
            {error && <p className="mt-3 font-bold text-red-300">{error}</p>}
            <button disabled={!email} onClick={startPrebook} className="mt-4 w-full rounded-[5px] bg-[#ff7f50] px-4 py-3 font-black uppercase tracking-widest text-slate-950 disabled:opacity-50">{t("experiencias.continue_payment")}</button>
          </div>}
        </>)}
      </div>
    </div>
  );
}
