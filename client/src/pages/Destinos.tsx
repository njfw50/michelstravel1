/* ────────────────────────────────────────────────────────────────────
   /destinos — Fase 2 (patch 01). Harmonia do Sênior + padrão /pacotes.
   Preço SÓ com fonte verificada no dia; sem fonte = "a confirmar".
   Fotos: HOTLINKS EXTERNOS (Unsplash/Pexels) — dependência conhecida
   (M22): a URL pode mudar ou morrer; o Léo confirma cada URL antes de
   publicar. Sem foto verificada, foto genérica local rotulada — nunca
   foto de outro destino. Zero "curadoria". Nada aqui publica sozinho: este arquivo
   nasce no preview e só promove com aprovação do presidente.
   ──────────────────────────────────────────────────────────────────── */
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, BadgeCheck, MapPin, Search } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { SEO } from "@/components/SEO";
import { HumanPresenceBlock } from "@/components/fase2/HumanPresenceBlock";
import { DotToggle } from "@/components/fase2/DotToggle";
import { SectorDotBox } from "@/components/fase2/SectorDotBox";
import { AGENCY_PHONE_DISPLAY, buildWhatsAppHref, buildWhatsAppMessage } from "@/lib/contact";
import type { ContactLanguage } from "@/lib/contact";

/* Destinos com foto por hotlink externo (Unsplash/Pexels) — NÃO são
   assets do repo (M22). Destino fora desta lista NÃO entra na grade até
   a direção de arte entregar a foto real dele. */
const DESTINATIONS: Array<{ code: string; name: string; country: string; image: string }> = [
  { code: "GIG", name: "Rio de Janeiro", country: "Brasil", image: "https://images.unsplash.com/photo-1483729558449-99ef09a8c325?q=80&w=800&auto=format&fit=crop" },
  { code: "GRU", name: "São Paulo", country: "Brasil", image: "https://images.pexels.com/photos/2529048/pexels-photo-2529048.jpeg?auto=compress&cs=tinysrgb&w=1000&h=625&fit=crop" },
  { code: "MCO", name: "Orlando", country: "Estados Unidos", image: "https://images.unsplash.com/photo-1597466599360-3b9775841aec?q=80&w=800&auto=format&fit=crop" },
  { code: "LIS", name: "Lisboa", country: "Portugal", image: "https://images.unsplash.com/photo-1525207934214-58e69a8f8a3e?q=80&w=800&auto=format&fit=crop" },
  { code: "CDG", name: "Paris", country: "França", image: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?q=80&w=800&auto=format&fit=crop" },
  { code: "EWR", name: "Nova York", country: "Estados Unidos", image: "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?q=80&w=800&auto=format&fit=crop" },
  { code: "MIA", name: "Miami", country: "Estados Unidos", image: "https://images.unsplash.com/photo-1514214246283-d427a95c5d2f?q=80&w=800&auto=format&fit=crop" },
];

export default function Destinos() {
  const { t, language } = useI18n();
  const [search, setSearch] = useState("");
  const [dotEnabled, setDotEnabled] = useState(true);
  const lang = (language || "pt") as ContactLanguage;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return DESTINATIONS;
    return DESTINATIONS.filter(
      (d) => d.name.toLowerCase().includes(q) || d.country.toLowerCase().includes(q),
    );
  }, [search]);

  const whatsappHref = (dest: string) =>
    buildWhatsAppHref(
      buildWhatsAppMessage({
        language: lang,
        topic: t("fase2.destinos.cta_whatsapp"),
        details: [dest, `${t("fase2.destinos.no_price")} — ${AGENCY_PHONE_DISPLAY}`],
      }),
    );

  return (
    <div className="min-h-screen bg-[#FBF7EF] text-[#101E42]">
      <SEO title={t("fase2.destinos.title")} description={t("fase2.destinos.subtitle")} path="/destinos" />

      <section className="relative overflow-hidden bg-[#0B1B3A] pb-6 pt-5 md:pb-12 md:pt-10">
        <div className="absolute inset-0">
          <img src="/images/hero-jet-sunset.jpg" alt="" className="h-full w-full object-cover opacity-30" />
          <div className="mt-hero-scrim absolute inset-0" />
        </div>
        <div className="container relative z-10 mx-auto max-w-6xl px-4">
          <Link href="/" className="mb-8 flex w-fit items-center gap-2 text-[12px] font-extrabold uppercase tracking-widest text-slate-300 transition-colors hover:text-white">
            <ArrowLeft className="h-4 w-4" /> {t("packages.back_home")}
          </Link>
          <span className="mt-eyebrow mt-eyebrow--gold">
            <MapPin className="h-4 w-4" />
            {t("fase2.destinos.badge")}
          </span>
          <h1 className="font-display mt-4 max-w-3xl text-[1.75rem] font-extrabold leading-[1.1] tracking-tight text-white md:text-5xl md:leading-[1.05]">
            {t("fase2.destinos.title")}
          </h1>
          <p className="mt-4 max-w-2xl text-sm font-medium leading-snug text-white md:mt-6 md:text-xl md:leading-relaxed">
            {t("fase2.destinos.subtitle")}
          </p>
          <p className="mt-provenance mt-8 !text-slate-400">
            <BadgeCheck className="h-4 w-4 text-[#E8B65D]" />
            {t("fase2.destinos.provenance")}
          </p>
        </div>
      </section>

      <section className="mt-section container mx-auto max-w-6xl px-4">
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7594]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("fase2.destinos.search_placeholder")}
              aria-label={t("fase2.destinos.search_placeholder")}
              className="h-12 w-full rounded-2xl border border-[#101E42]/15 bg-white pl-11 pr-4 text-[14px] font-medium text-[#101E42] outline-none placeholder:text-[#6B7594] focus:border-[#E8B65D]"
            />
          </div>
          <DotToggle sector="destinos" enabled={dotEnabled} onChange={setDotEnabled} />
        </div>

        {dotEnabled && <div className="mb-6"><SectorDotBox sector="destinos" /></div>}

        {filtered.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((d) => (
              <article key={d.code} className="flex flex-col overflow-hidden rounded-[24px] border border-[#101E42]/10 bg-white shadow-[0_12px_28px_-10px_rgba(15,23,42,0.14)]">
                {/* F2 (revisão Léo 11/dez): os 7 cartões são o conteúdo
                    central da página e ficam abaixo da dobra no
                    carregamento — `lazy` fazia as fotos nunca
                    dispararem na captura (só gradiente + alt cortado).
                    `eager` aqui; o fundo navy evita o campo cinza
                    claro caso um hotlink falhe. */}
                <div className="relative aspect-[16/9] overflow-hidden bg-[#0B1B3A]">
                  <img src={d.image} alt={d.name} className="block h-full w-full object-cover" loading="eager" />
                  <div className="mt-photo-scrim absolute inset-0" />
                  <div className="absolute bottom-3 left-4">
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-white/90">{d.country}</p>
                    <h3 className="font-display text-xl font-extrabold leading-tight text-white">{d.name}</h3>
                  </div>
                </div>
                <div className="flex flex-1 flex-col justify-between gap-4 p-4">
                  {/* Sem preço verificado na fonte: "a confirmar" — nunca valor. */}
                  <p className="text-[13px] font-bold leading-relaxed text-[#3D4A6B]">
                    {t("fase2.destinos.no_price")}
                  </p>
                  <div className="flex flex-col gap-2">
                    <a
                      href={whatsappHref(d.name)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-11 items-center justify-center rounded-xl bg-[#0B1B3A] px-4 text-[12px] font-extrabold uppercase tracking-widest text-white transition-transform hover:scale-[1.02] active:scale-95"
                    >
                      {t("fase2.destinos.cta_whatsapp")}
                    </a>
                    <a href="/#busca" className="flex h-11 items-center justify-center rounded-xl border border-[#101E42]/15 bg-white px-4 text-[12px] font-extrabold uppercase tracking-widest text-[#101E42]">
                      {t("fase2.destinos.cta_search")}
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-[24px] border border-dashed border-[#101E42]/15 bg-white/60 py-12 text-center">
            <p className="text-[12px] font-extrabold uppercase tracking-widest text-[#6B7594]">
              {t("fase2.destinos.empty")}
            </p>
          </div>
        )}

        <HumanPresenceBlock />
      </section>
    </div>
  );
}
