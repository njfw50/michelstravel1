/* ────────────────────────────────────────────────────────────────────
   /universal — Fase 2 (patch 03). Ingressos + hotéis na mesma página.
   Venda real SÓ com fonte confirmada. O hotel abaixo é CARTÃO DE
   EXEMPLO: DoubleTree by Hilton at the Entrance to Universal Orlando,
   4 estrelas, nota 8.6/10 (TAAP, verificado em 2026-11-24, pacote
   orlando-jan-2027) — preço daquela verificação está vencido, então o
   cartão mostra "Preço a confirmar" e está rotulado como exemplo, com
   foto ilustrativa (não é o hotel). Foto de parque temático específica
   ainda não existe no repo — nunca usar foto de outro parque.
   Zero "curadoria". Preview only; promove só com aprovação.
   ──────────────────────────────────────────────────────────────────── */
import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, BadgeCheck, Ticket, BedDouble } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { SEO } from "@/components/SEO";
import { HumanPresenceBlock } from "@/components/fase2/HumanPresenceBlock";
import { DotToggle } from "@/components/fase2/DotToggle";
import { SectorDotBox } from "@/components/fase2/SectorDotBox";
import { buildWhatsAppHref, buildWhatsAppMessage } from "@/lib/contact";
import type { ContactLanguage } from "@/lib/contact";

export default function Universal() {
  const { t, language } = useI18n();
  const [dotEnabled, setDotEnabled] = useState(true);
  const lang = (language || "pt") as ContactLanguage;

  const planHref = () =>
    buildWhatsAppHref(
      buildWhatsAppMessage({
        language: lang,
        topic: t("fase2.universal.cta"),
        details: ["Universal Orlando", t("fase2.universal.no_price")],
      }),
    );

  return (
    <div className="min-h-screen bg-[#FBF7EF] text-[#101E42]">
      <SEO title={t("fase2.universal.title")} description={t("fase2.universal.subtitle")} path="/universal" />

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
            <Ticket className="h-4 w-4" />
            {t("fase2.universal.badge")}
          </span>
          <h1 className="font-display mt-4 max-w-3xl text-[1.75rem] font-extrabold leading-[1.1] tracking-tight text-white md:text-5xl md:leading-[1.05]">
            {t("fase2.universal.title")}
          </h1>
          <p className="mt-4 max-w-2xl text-sm font-medium leading-snug text-white md:mt-6 md:text-xl md:leading-relaxed">
            {t("fase2.universal.subtitle")}
          </p>
          <p className="mt-provenance mt-8 !text-slate-400">
            <BadgeCheck className="h-4 w-4 text-[#E8B65D]" />
            {t("fase2.universal.tickets_unknown")}
          </p>
        </div>
      </section>

      <section className="mt-section container mx-auto max-w-6xl px-4">
        <div className="mb-6 flex justify-end">
          <DotToggle sector="universal" enabled={dotEnabled} onChange={setDotEnabled} />
        </div>
        {dotEnabled && <div className="mb-6"><SectorDotBox sector="universal" /></div>}

        {/* Ingressos — sem fonte confirmada, nada à venda aqui. */}
        <h2 className="font-display mb-4 text-2xl font-extrabold tracking-tight">{t("fase2.universal.tickets_title")}</h2>
        <div className="mb-10 rounded-[24px] border border-dashed border-[#101E42]/15 bg-white/60 p-6">
          <p className="text-[14px] font-medium leading-relaxed text-[#3D4A6B]">
            {t("fase2.universal.tickets_unknown")}
          </p>
          <a
            href={planHref()}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex h-11 items-center justify-center rounded-xl bg-[#0B1B3A] px-6 text-[12px] font-extrabold uppercase tracking-widest text-white transition-transform hover:scale-[1.02] active:scale-95"
          >
            {t("fase2.universal.cta")}
          </a>
        </div>

        {/* Hotéis — cartão de exemplo rotulado; venda só com fonte. */}
        <h2 className="font-display mb-4 text-2xl font-extrabold tracking-tight">{t("fase2.universal.hotels_title")}</h2>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {/* M20: sem foto real verificada do hotel, nenhum <img> aqui —
              a foto anterior era um jato ao pôr do sol. Só nome + preço
              a confirmar, com o rótulo de exemplo. */}
          <article className="flex flex-col overflow-hidden rounded-[24px] border border-[#101E42]/10 bg-white shadow-[0_12px_28px_-10px_rgba(15,23,42,0.14)]">
            <div className="flex flex-1 flex-col justify-between gap-3 p-4">
              <div>
                <span className="inline-block rounded-full bg-slate-950/70 px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest text-white">
                  {t("fase2.universal.hotel_example")}
                </span>
                <h3 className="font-display mt-3 text-lg font-extrabold leading-tight">DoubleTree by Hilton at the Entrance to Universal Orlando</h3>
                <p className="mt-2 text-[13px] font-bold text-[#101E42]">{t("fase2.universal.no_price")}</p>
              </div>
              <a
                href={planHref()}
                target="_blank"
                rel="noreferrer"
                className="flex h-11 items-center justify-center rounded-xl bg-[#0B1B3A] px-4 text-[12px] font-extrabold uppercase tracking-widest text-white transition-transform hover:scale-[1.02] active:scale-95"
              >
                {t("fase2.universal.cta")}
              </a>
            </div>
          </article>
        </div>

        <HumanPresenceBlock />
      </section>
    </div>
  );
}
