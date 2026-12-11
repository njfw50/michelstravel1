/* ────────────────────────────────────────────────────────────────────
   /cruzeiros — Fase 2 (patch 02). Harmonia do Sênior + padrão /pacotes.
   As regiões abaixo são CATEGORIAS de navegação, não ofertas: nenhum
   navio, data ou preço aparece sem fonte confirmada naquele dia.
   Regra da casa (negociação, nunca publicidade): voo 2 dias antes do
   embarque, hotel 2 noites antes e 1 noite depois, retorno no dia
   seguinte. Zero "curadoria". Preview only; promove só com aprovação.
   ──────────────────────────────────────────────────────────────────── */
import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, BadgeCheck, Ship } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { SEO } from "@/components/SEO";
import { HumanPresenceBlock } from "@/components/fase2/HumanPresenceBlock";
import { DotToggle } from "@/components/fase2/DotToggle";
import { SectorDotBox } from "@/components/fase2/SectorDotBox";
import { buildWhatsAppHref, buildWhatsAppMessage } from "@/lib/contact";
import type { ContactLanguage } from "@/lib/contact";

/* Categorias de região — sem navio, sem data, sem preço. Cada cartão
   leva à cotação no WhatsApp, onde a oferta real é confirmada. */
const REGIONS = ["region_caribbean", "region_mediterranean", "region_northern_europe", "region_south_america"] as const;

export default function Cruzeiros() {
  const { t, language } = useI18n();
  const [dotEnabled, setDotEnabled] = useState(true);
  const lang = (language || "pt") as ContactLanguage;

  const quoteHref = (region: string) =>
    buildWhatsAppHref(
      buildWhatsAppMessage({
        language: lang,
        topic: t("fase2.cruzeiros.cta"),
        details: [region, t("fase2.cruzeiros.no_price")],
      }),
    );

  return (
    <div className="min-h-screen bg-[#FBF7EF] text-[#101E42]">
      <SEO title={t("fase2.cruzeiros.title")} description={t("fase2.cruzeiros.subtitle")} path="/cruzeiros" />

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
            <Ship className="h-4 w-4" />
            {t("fase2.cruzeiros.badge")}
          </span>
          <h1 className="font-display mt-4 max-w-3xl text-[1.75rem] font-extrabold leading-[1.1] tracking-tight text-white md:text-5xl md:leading-[1.05]">
            {t("fase2.cruzeiros.title")}
          </h1>
          <p className="mt-4 max-w-2xl text-sm font-medium leading-snug text-white md:mt-6 md:text-xl md:leading-relaxed">
            {t("fase2.cruzeiros.subtitle")}
          </p>
          <p className="mt-provenance mt-8 !text-slate-400">
            <BadgeCheck className="h-4 w-4 text-[#E8B65D]" />
            {t("fase2.cruzeiros.includes_note")}
          </p>
        </div>
      </section>

      <section className="mt-section container mx-auto max-w-6xl px-4">
        <div className="mb-6 flex justify-end">
          <DotToggle sector="cruzeiros" enabled={dotEnabled} onChange={setDotEnabled} />
        </div>
        {dotEnabled && <div className="mb-6"><SectorDotBox sector="cruzeiros" /></div>}

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-2">
          {REGIONS.map((region) => (
            <article key={region} className="flex flex-col justify-between gap-4 rounded-[24px] border border-[#101E42]/10 bg-white p-6 shadow-[0_12px_28px_-10px_rgba(15,23,42,0.14)]">
              <div>
                <h3 className="font-display text-xl font-extrabold leading-tight tracking-tight">{t(`fase2.cruzeiros.${region}`)}</h3>
                <p className="mt-2 text-[13px] font-medium leading-relaxed text-[#3D4A6B]">
                  {t("fase2.cruzeiros.departure_unknown")}
                </p>
                <p className="mt-1 text-[13px] font-bold leading-relaxed text-[#101E42]">
                  {t("fase2.cruzeiros.no_price")}
                </p>
              </div>
              <a
                href={quoteHref(t(`fase2.cruzeiros.${region}`))}
                target="_blank"
                rel="noreferrer"
                className="flex h-11 items-center justify-center rounded-xl bg-[#0B1B3A] px-4 text-[12px] font-extrabold uppercase tracking-widest text-white transition-transform hover:scale-[1.02] active:scale-95"
              >
                {t("fase2.cruzeiros.cta")}
              </a>
            </article>
          ))}
        </div>

        <HumanPresenceBlock />
      </section>
    </div>
  );
}
