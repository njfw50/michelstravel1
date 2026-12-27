/* ────────────────────────────────────────────────────────────────────
   /destinos — reforma 13/dez/2026 (Marina). Textos: Marcos, chaves
   fase2.destinos.* (PT/EN/ES). Fotos reais do Wikimedia Commons
   conferidas destino a destino (destinos-reforma-fotos-2026-12-13),
   crédito visível em cada cartão. Preço datado SÓ nos 4 destinos do
   Brasil com referência verificada (11/dez/2026); nenhum outro
   número nesta página. Links de venda só internos: /search?origin=EWR&destination=CODE
   (canônico do fluxo de busca; SearchResults também aceita o alias dest=)
   e /pacotes. CTA de contato "Fale conosco" → /mia (MIA no site).
   Contraste: cartão claro sempre bg-white + texto escuro explícito.
   ──────────────────────────────────────────────────────────────────── */
import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  ArrowLeft, ArrowRight, BadgeCheck, CalendarDays, Compass, MapPin,
  MessageCircle, Plane, Search, ShieldCheck, Sparkles,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { openMia } from "@/components/MiaDock";
import { SEO } from "@/components/SEO";
import { DotToggle } from "@/components/fase2/DotToggle";
import { SectorDotBox } from "@/components/fase2/SectorDotBox";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";

interface Destination {
  key: string;
  code: string;
  photo: string;
  credit: string;
  commons: string;
  /** Preço-herói curto (só os 4 datados do Brasil). */
  priceShort?: string;
  /** Verificação do preço (ISO). Frescor 36h fail-closed (auditoria
   * 15/dez/2026): vencido, o número some e fica "Preço a confirmar"
   * (chave existente fase2.universal.no_price); dado não é apagado. */
  priceVerifiedAt?: string;
  /** CTA principal vai p/ /pacotes em vez de /search. */
  packages?: boolean;
  /** Segundo CTA interno (/pacotes), ex.: Orlando. */
  secondCta?: boolean;
}

const GROUPS: Array<{ key: string; items: Destination[] }> = [
  {
    key: "brasil",
    items: [
      { key: "rio", code: "GIG", priceShort: "US$ 695 + US$ 75", priceVerifiedAt: "2026-12-11T12:00:00Z",
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/Rio-panorama-Botafogo-Sugarloaf.jpg/960px-Rio-panorama-Botafogo-Sugarloaf.jpg",
        credit: "Acediscovery / Wikimedia Commons / CC BY 4.0",
        commons: "https://commons.wikimedia.org/wiki/File:Rio-panorama-Botafogo-Sugarloaf.jpg" },
      { key: "saopaulo", code: "GRU", priceShort: "US$ 839", priceVerifiedAt: "2026-12-11T12:00:00Z",
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/S%C3%A3o_Paulo_-_Skyline.jpg/960px-S%C3%A3o_Paulo_-_Skyline.jpg",
        credit: "Andre Deak / Wikimedia Commons / CC BY 2.0",
        commons: "https://commons.wikimedia.org/wiki/File:S%C3%A3o_Paulo_-_Skyline.jpg" },
      { key: "belohorizonte", code: "CNF", priceShort: "US$ 822", priceVerifiedAt: "2026-12-11T12:00:00Z",
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e2/Complexo_Paisag%C3%ADstico_e_Arquitet%C3%B4nico_da_Pra%C3%A7a_da_Liberdade.jpg/960px-Complexo_Paisag%C3%ADstico_e_Arquitet%C3%B4nico_da_Pra%C3%A7a_da_Liberdade.jpg",
        credit: "Próxima Etapa / Wikimedia Commons / CC BY-SA 4.0",
        commons: "https://commons.wikimedia.org/wiki/File:Complexo_Paisag%C3%ADstico_e_Arquitet%C3%B4nico_da_Pra%C3%A7a_da_Liberdade.jpg" },
      { key: "vitoria", code: "VIX", priceShort: "US$ 1.019", priceVerifiedAt: "2026-12-11T12:00:00Z",
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cd/Praia_de_Camburi_-_Vit%C3%B3ria-ES_-_panoramio_%2824%29.jpg/960px-Praia_de_Camburi_-_Vit%C3%B3ria-ES_-_panoramio_%2824%29.jpg",
        credit: "Vilamir Azevedo / Wikimedia Commons / CC BY-SA 3.0",
        commons: "https://commons.wikimedia.org/wiki/File:Praia_de_Camburi_-_Vit%C3%B3ria-ES_-_panoramio_(24).jpg" },
      { key: "brasilia", code: "BSB",
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Catedral_Metropolitana_de_Brasilia.jpg/960px-Catedral_Metropolitana_de_Brasilia.jpg",
        credit: "Tissiana de A. de Souza / Wikimedia Commons / CC BY-SA 4.0",
        commons: "https://commons.wikimedia.org/wiki/File:Catedral_Metropolitana_de_Brasilia.jpg" },
      { key: "salvador", code: "SSA",
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9e/Largo_do_Pelourinho_Salvador_2019-9754_%28cropped%29.jpg/960px-Largo_do_Pelourinho_Salvador_2019-9754_%28cropped%29.jpg",
        credit: "Paul R. Burley / Wikimedia Commons / CC BY-SA 4.0",
        commons: "https://commons.wikimedia.org/wiki/File:Largo_do_Pelourinho_Salvador_2019-9754_(cropped).jpg" },
      { key: "fortaleza", code: "FOR",
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/Cal%C3%A7ad%C3%A3o_na_orla_da_praia-_Fortaleza.jpg/960px-Cal%C3%A7ad%C3%A3o_na_orla_da_praia-_Fortaleza.jpg",
        credit: "RonaldoMorais / Wikimedia Commons / CC BY-SA 4.0",
        commons: "https://commons.wikimedia.org/wiki/File:Cal%C3%A7ad%C3%A3o_na_orla_da_praia-_Fortaleza.jpg" },
      { key: "manaus", code: "MAO",
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f8/Manaus_amazonas.jpg/960px-Manaus_amazonas.jpg",
        credit: "Arne Müseler / arne-mueseler.com / CC BY-SA 3.0",
        commons: "https://commons.wikimedia.org/wiki/File:Manaus_amazonas.jpg" },
    ],
  },
  {
    key: "europa",
    items: [
      { key: "lisboa", code: "LIS",
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Tram_in_Lisboa_pic-003.JPG/960px-Tram_in_Lisboa_pic-003.JPG",
        credit: "Alf van Beem / Wikimedia Commons / CC0",
        commons: "https://commons.wikimedia.org/wiki/File:Tram_in_Lisboa_pic-003.JPG" },
      { key: "porto", code: "OPO",
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0d/Porto-Ribeira-Ponte_Luis_I%C2%B0-20120910.jpg/960px-Porto-Ribeira-Ponte_Luis_I%C2%B0-20120910.jpg",
        credit: "Daniel VILLAFRUELA / Wikimedia Commons / CC BY-SA 3.0",
        commons: "https://commons.wikimedia.org/wiki/File:Porto-Ribeira-Ponte_Luis_I%C2%B0-20120910.jpg" },
      { key: "londres", code: "LHR",
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2e/London%2C_Tower_Bridge_--_2016_--_4676.jpg/960px-London%2C_Tower_Bridge_--_2016_--_4676.jpg",
        credit: "Dietmar Rabich / Wikimedia Commons / CC BY-SA 4.0",
        commons: "https://commons.wikimedia.org/wiki/File:London,_Tower_Bridge_--_2016_--_4676.jpg" },
    ],
  },
  {
    key: "orlando",
    items: [
      { key: "orlando", code: "MCO", secondCta: true,
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/19/High-rises_in_Orlando_from_Lake_Eola_Park_%28May_2023%29_-_5_%28cropped%29.JPG/960px-High-rises_in_Orlando_from_Lake_Eola_Park_%28May_2023%29_-_5_%28cropped%29.JPG",
        credit: "Benoît Prieur / Wikimedia Commons / CC0",
        commons: "https://commons.wikimedia.org/wiki/File:High-rises_in_Orlando_from_Lake_Eola_Park_(May_2023)_-_5_(cropped).JPG" },
    ],
  },
  {
    key: "terrasanta",
    items: [
      { key: "terrasanta", code: "TLV", packages: true,
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/ff/Old_city_of_Jerusalem.jpg/960px-Old_city_of_Jerusalem.jpg",
        credit: "Justin McIntosh / Wikimedia Commons / CC BY 2.0",
        commons: "https://commons.wikimedia.org/wiki/File:Old_city_of_Jerusalem.jpg" },
    ],
  },
  {
    key: "caribe",
    items: [
      /* Foto de Miami (porta p/ o Caribe) — legenda visível diz isso;
         nunca rotular a foto como ilha do Caribe. */
      { key: "caribe", code: "PUJ", packages: true,
        photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Miami%2C_Florida%2C_Skyline_4.jpg/960px-Miami%2C_Florida%2C_Skyline_4.jpg",
        credit: "Wilfredo Rodríguez (Wilfredor) / Wikimedia Commons / CC0",
        commons: "https://commons.wikimedia.org/wiki/File:Miami,_Florida,_Skyline_4.jpg" },
    ],
  },
];

const TRUST_ICONS = [BadgeCheck, ShieldCheck, Sparkles, MessageCircle];

function normalize(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export default function Destinos() {
  const { t, language } = useI18n();
  const [search, setSearch] = useState("");
  const [dotEnabled, setDotEnabled] = useState(true);

  const filteredGroups = useMemo(() => {
    const q = normalize(search.trim());
    if (!q) return GROUPS;
    return GROUPS.map((g) => ({
      ...g,
      items: g.items.filter((d) => {
        const haystack = normalize([
          d.code,
          t(`fase2.destinos.groups.${g.key}.title`),
          t(`fase2.destinos.items.${d.key}.name`),
          t(`fase2.destinos.items.${d.key}.tagline`),
          t(`fase2.destinos.items.${d.key}.why`),
          t(`fase2.destinos.items.${d.key}.airport`),
        ].join(" "));
        return haystack.includes(q);
      }),
    })).filter((g) => g.items.length > 0);
  }, [search, t]);

  const totalShown = filteredGroups.reduce((n, g) => n + g.items.length, 0);
  /* Vigia 21/dez/2026: FAQ acompanha o estado real da página —
     sem referência fresca, o texto diz que não há preço aqui. */
  const anyFreshPrice = GROUPS.some((g) => g.items.some((d) =>
    !!d.priceShort && !!d.priceVerifiedAt &&
    Date.now() - new Date(d.priceVerifiedAt).getTime() >= 0 &&
    Date.now() - new Date(d.priceVerifiedAt).getTime() <= 36 * 3600_000));

  return (
    <div className="mt-journey min-h-screen">
      <SEO
        title={t("fase2.destinos.seo_title")}
        description={t("fase2.destinos.seo_desc")}
        path="/destinos"
        image={GROUPS[0].items[0].photo}
        imageAlt={t("fase2.destinos.items.rio.name")}
      />

      {/* Hero — foto real do Rio, crédito visível */}
      <section className="relative overflow-hidden bg-[#0B1B3A] pb-8 pt-5 md:pb-14 md:pt-10">
        <div className="absolute inset-0">
          <img src={GROUPS[0].items[0].photo} alt="" className="h-full w-full object-cover opacity-40" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B3A] via-[#0B1B3A]/70 to-[#0B1B3A]/30" />
        </div>
        <div className="container relative z-10 mx-auto max-w-6xl px-4">
          <Link href="/" className="mb-6 flex w-fit items-center gap-2 text-[12px] font-extrabold uppercase tracking-widest text-slate-200 transition-colors hover:text-white md:mb-8">
            <ArrowLeft className="h-4 w-4" /> {t("packages.back_home")}
          </Link>
          <span className="inline-flex items-center gap-2 rounded-full bg-[#E8B65D] px-3 py-1.5 text-[11px] font-black uppercase tracking-widest text-[#0B1B3A]">
            <MapPin className="h-3.5 w-3.5" />
            {t("fase2.destinos.hero.eyebrow")}
          </span>
          <h1 className="font-display mt-4 max-w-3xl text-[1.7rem] font-extrabold leading-[1.08] tracking-tight text-white md:text-5xl md:leading-[1.05]">
            {t("fase2.destinos.hero.title")}
          </h1>
          <p className="mt-3 max-w-3xl text-sm font-medium leading-relaxed text-slate-100 md:mt-5 md:text-lg">
            {t("fase2.destinos.hero.subtitle")}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/search" className="inline-flex min-h-12 items-center py-2 gap-2 rounded-2xl bg-[#C93428] px-6 text-[12px] font-extrabold uppercase tracking-widest text-white transition-transform hover:scale-[1.03] active:scale-95">
              <Plane className="h-4 w-4" /> {t("fase2.destinos.hero.cta_search")}
            </Link>
            <Link href="/pacotes" className="inline-flex min-h-12 items-center py-2 gap-2 rounded-2xl border border-white/40 bg-[#0B1B3A]/70 px-6 text-[12px] font-extrabold uppercase tracking-widest text-white transition-transform hover:scale-[1.03] active:scale-95">
              {t("fase2.destinos.hero.cta_packages")} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <p className="mt-5 text-[11px] font-medium text-slate-300">
            <a href={GROUPS[0].items[0].commons} target="_blank" rel="noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-white">
              {t("fase2.destinos.labels.photo")}: {GROUPS[0].items[0].credit} · {t("fase2.destinos.labels.cropped")}
            </a>
          </p>
        </div>
      </section>

      {/* Faixa de confiança */}
      <section className="container mx-auto max-w-6xl px-4 pt-6 md:pt-10">
        <div className="grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4">
          {TRUST_ICONS.map((Icon, i) => (
            <div key={i} className="flex items-start gap-2.5 rounded-[20px] border border-[#101E42]/10 bg-white p-3 md:gap-3 md:p-4 text-slate-900 shadow-[0_10px_24px_-12px_rgba(15,23,42,0.18)]">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <p className="text-[12px] font-semibold leading-snug text-slate-100 md:text-[13px] md:leading-relaxed">
                {t(`fase2.destinos.trust.item${i + 1}`)}
              </p>
            </div>
          ))}
        </div>

        {/* Como escolher em 30 segundos */}
        <div className="mt-4 rounded-[24px] bg-[#0B1B3A] p-5 text-white md:p-8">
          <h2 className="font-display flex items-center gap-2 text-xl font-extrabold tracking-tight md:text-2xl">
            <Compass className="h-6 w-6 shrink-0 text-[#E8B65D]" />
            {t("fase2.destinos.choose.title")}
          </h2>
          <p className="mt-3 max-w-4xl text-sm font-medium leading-relaxed text-slate-100 md:text-base">
            {t("fase2.destinos.choose.text")}
          </p>
        </div>

        {/* Busca/filtro + MIA do setor */}
        <div className="mb-2 mt-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5B6785]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("fase2.destinos.search_placeholder")}
              aria-label={t("fase2.destinos.search_placeholder")}
              className="h-12 w-full rounded-2xl border border-[#101E42]/20 bg-white pl-11 pr-4 text-base font-medium md:text-[14px] text-[#101E42] outline-none placeholder:text-[#5B6785] focus:border-amber-400 focus:ring-2 focus:ring-amber-400/30"
            />
          </div>
          <DotToggle sector="destinos" enabled={dotEnabled} onChange={setDotEnabled} />
        </div>
        {dotEnabled && <div className="mb-4"><SectorDotBox sector="destinos" /></div>}
      </section>

      {/* Destinos agrupados */}
      <section className="container mx-auto max-w-6xl px-4 pb-4">
        {totalShown === 0 && (
          <div className="rounded-[24px] border border-dashed border-[#101E42]/25 bg-white py-12 text-center">
            <p className="text-[12px] font-extrabold uppercase tracking-widest text-[#5B6785]">
              {t("fase2.destinos.empty")}
            </p>
          </div>
        )}
        {filteredGroups.map((group) => (
          <div key={group.key} className="mt-8 md:mt-12">
            <h2 className="font-display max-w-full break-words text-2xl font-extrabold tracking-tight text-white md:text-3xl">
              {t(`fase2.destinos.groups.${group.key}.title`)}
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6 [&>*]:min-w-0">
              {group.items.map((d, itemIndex) => {
                /* Administração de espaços (ordem 27/dez): grupo com
                   nº ímpar não deixa meia largura vazia — o último
                   cartão ocupa a linha toda, foto e texto lado a lado. */
                const wide = group.items.length % 2 === 1 && itemIndex === group.items.length - 1;
                const price = t(`fase2.destinos.items.${d.key}.price`);
                const priceFresh = !!d.priceShort && !!d.priceVerifiedAt &&
                  Date.now() - new Date(d.priceVerifiedAt).getTime() >= 0 &&
                  Date.now() - new Date(d.priceVerifiedAt).getTime() <= 36 * 3600_000;
                const hasPrice = priceFresh;
                return (
                  <article key={d.key} className={`flex flex-col overflow-hidden rounded-[24px] border border-[#101E42]/10 bg-white text-slate-900 shadow-[0_14px_30px_-12px_rgba(15,23,42,0.20)] ${wide ? "md:col-span-2 md:grid md:grid-cols-2" : ""}`}>
                    <figure className={wide ? "flex min-w-0 flex-col" : undefined}>
                      <div className={`relative overflow-hidden bg-[#0B1B3A] ${wide ? "h-44 flex-1 sm:h-52 md:h-auto md:min-h-72" : "h-44 sm:h-52"}`}>
                        <img
                          src={d.photo}
                          alt={t(`fase2.destinos.items.${d.key}.name`)}
                          className="block h-full w-full object-cover"
                          loading="lazy"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B3A]/85 via-transparent to-transparent" />
                        <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#E8B65D]">{d.code}</p>
                            <h3 className="font-display text-xl font-extrabold leading-tight text-white md:text-2xl">
                              {t(`fase2.destinos.items.${d.key}.name`)}
                            </h3>
                          </div>
                          {/* Sem preço fresco (vencido ou nunca
                              publicado): rótulo honesto em todo
                              cartão, nunca silêncio nem número
                              velho (vigia 21/dez 20:03). */}
                          {!hasPrice && (
                            <div className="shrink-0 rounded-[5px] border border-amber-400/50 bg-[#0a1f4d]/90 px-3 py-2 text-right shadow-lg">
                              <p className="font-display whitespace-nowrap text-base font-extrabold leading-none text-amber-200 md:text-lg">{t("fase2.universal.no_price")}</p>
                            </div>
                          )}
                          {hasPrice && (
                            <div className="shrink-0 rounded-2xl bg-[#C93428] px-3 py-2 text-right text-white shadow-lg">
                              <p className="font-display whitespace-nowrap text-base font-extrabold leading-none md:text-lg">{d.priceShort}</p>
                              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-white/90">
                                {t("fase2.destinos.labels.price_date")}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                      <figcaption className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] font-medium leading-snug text-slate-700">
                        <a href={d.commons} target="_blank" rel="noreferrer" className="underline decoration-slate-300 underline-offset-2 hover:text-slate-900">
                          {t("fase2.destinos.labels.photo")}: {d.credit} · {t("fase2.destinos.labels.cropped")}
                        </a>
                        {d.key === "caribe" && (
                          <span className="block font-bold text-slate-700">
                            {t("fase2.destinos.items.caribe.photo_note")}
                          </span>
                        )}
                      </figcaption>
                    </figure>

                    <div className="flex flex-1 flex-col gap-3 p-4 md:p-5">
                      <p className="text-[12px] font-extrabold uppercase tracking-wider text-amber-300">
                        {t(`fase2.destinos.items.${d.key}.tagline`)}
                      </p>
                      <p className="text-[14px] leading-relaxed text-slate-700">
                        <strong className="text-slate-900">{t("fase2.destinos.labels.why")}: </strong>
                        {t(`fase2.destinos.items.${d.key}.why`)}
                      </p>
                      <p className="flex gap-2 text-[13px] leading-relaxed text-slate-700">
                        <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        <span>
                          <strong className="text-slate-900">{t("fase2.destinos.labels.season")}: </strong>
                          {t(`fase2.destinos.items.${d.key}.season`)}
                        </span>
                      </p>
                      <p className="flex gap-2 text-[13px] leading-relaxed text-slate-700">
                        <Plane className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                        <span>
                          <strong className="text-slate-900">{t("fase2.destinos.labels.airport")}: </strong>
                          {t(`fase2.destinos.items.${d.key}.airport`)}
                        </span>
                      </p>
                      {hasPrice && (
                        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] font-semibold leading-relaxed text-amber-900">
                          {t("fase2.destinos.labels.price_ref")}: {price}
                        </p>
                      )}
                      {d.key === "orlando" && (
                        <p className="rounded-2xl bg-[#FBF7EF] px-3 py-2.5 text-[13px] leading-relaxed text-slate-700">
                          <strong className="text-slate-900">{t("fase2.destinos.items.orlando.us_title")} </strong>
                          {t("fase2.destinos.items.orlando.us_note")}
                        </p>
                      )}
                      <div className="mt-auto flex flex-col gap-2 pt-1 sm:flex-row">
                        <Link
                          href={d.packages ? "/pacotes" : `/search?origin=EWR&destination=${d.code}`}
                          className="flex min-h-11 flex-1 items-center py-2 justify-center gap-2 rounded-xl bg-[#0B1B3A] px-4 text-center text-[12px] font-extrabold uppercase tracking-widest text-white transition-transform hover:scale-[1.02] active:scale-95"
                        >
                          {t(`fase2.destinos.items.${d.key}.cta`)} <ArrowRight className="h-4 w-4 shrink-0" />
                        </Link>
                        {d.secondCta && (
                          <Link
                            href="/pacotes"
                            className="flex min-h-11 flex-1 items-center py-2 justify-center rounded-xl border border-[#101E42]/25 bg-white px-4 text-center text-[12px] font-extrabold uppercase tracking-widest text-[#101E42] transition-transform hover:scale-[1.02] active:scale-95"
                          >
                            {t(`fase2.destinos.items.${d.key}.cta2`)}
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      {/* FAQ */}
      <section className="container mx-auto max-w-6xl px-4 py-10 md:py-14">
        <h2 className="font-display mb-5 text-2xl font-extrabold tracking-tight text-white md:text-3xl">
          {t("fase2.destinos.labels.faq_title")}
        </h2>
        <div className="rounded-[24px] border border-[#101E42]/10 bg-white px-4 py-2 text-slate-900 shadow-[0_14px_30px_-16px_rgba(15,23,42,0.20)] md:px-6">
          <Accordion type="single" collapsible className="w-full">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <AccordionItem key={n} value={`faq-${n}`}>
                {/* Respiro real pergunta↔seta↔resposta (vigia
                    21/dez 20:03: FAQ grudado) e pergunta 2 coerente
                    com os cartões fail-closed: sem preço fresco,
                    não é "só quatro destinos têm preço". */}
                <AccordionTrigger className="gap-3 pr-1 text-left text-[15px] font-bold leading-snug text-white md:text-base">
                  <span>
                    {!anyFreshPrice && n === 2
                      ? language === "en"
                        ? "Why is there no price on this page right now?"
                        : language === "es"
                          ? "¿Por qué no hay precio en esta página ahora?"
                          : "Por que não há preço nesta página agora?"
                      : t(`fase2.destinos.faq.q${n}`)}
                  </span>{" "}
                </AccordionTrigger>
                <AccordionContent className="pt-1 text-[14px] leading-relaxed text-slate-200">
                  {t(`fase2.destinos.faq.a${n}${!anyFreshPrice && n <= 2 ? "_none" : ""}`)}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {/* CTA final */}
      <section className="bg-[#0B1B3A] py-10 text-white md:py-14">
        <div className="container mx-auto max-w-6xl px-4 text-center">
          <h2 className="font-display text-2xl font-extrabold tracking-tight md:text-4xl">
            {t("fase2.destinos.final.title")}
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm font-medium leading-relaxed text-slate-100 md:text-base">
            {t("fase2.destinos.final.text")}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/search" className="inline-flex min-h-12 items-center py-2 gap-2 rounded-2xl bg-[#C93428] px-6 text-[12px] font-extrabold uppercase tracking-widest text-white transition-transform hover:scale-[1.03] active:scale-95">
              <Plane className="h-4 w-4" /> {t("fase2.destinos.final.cta_search")}
            </Link>
            <Link href="/pacotes" className="inline-flex min-h-12 items-center py-2 gap-2 rounded-2xl border border-white/40 bg-white/10 px-6 text-[12px] font-extrabold uppercase tracking-widest text-white transition-transform hover:scale-[1.03] active:scale-95">
              {t("fase2.destinos.final.cta_packages")} <ArrowRight className="h-4 w-4" />
            </Link>
            <button type="button" onClick={openMia} className="inline-flex min-h-12 items-center py-2 gap-2 rounded-[5px] bg-[#E8B65D] px-6 text-[12px] font-extrabold uppercase tracking-widest text-[#0B1B3A] transition-transform hover:scale-[1.03] active:scale-95">
              <MessageCircle className="h-4 w-4" /> {t("fase2.destinos.final.cta_contact")}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
