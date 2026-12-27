/* ────────────────────────────────────────────────────────────────────
   HOME — redesign 2027 ("Revista de bordo").
   ATA MT-DESIGN-2027-001 · Diretriz de Execução Visual 2027 · Código
   Canônico: Cân. I (auditoria) · V (Livro da Vida) · XIV (segurança)
   · XVI (texto plano e preciso) · XVIII (soberania cognitiva — sem
   urgência falsa, sem dark pattern) · XIX (integridade das refs.) ·
   XXII (procedência — preço e fato com fonte e data visíveis) ·
   XXIII (fail-closed — sem número inventado no ar).

   O QUE MUDOU (vs. cloudflare-containers @377db97) — Parte 3:
   (D) parceiros: só companhias COM logo (filter antes do slice);
   (E) Toolbox: removidos "24°C" e "1 USD = 5.04 BRL" fixos — o cartão
       virou link honesto p/ /toolbox, sem número parado;
   (F) estatísticas sem fonte ("2,400+ rotas", "45+ parceiros",
       "120k viajantes", "<2s") REMOVIDAS — no lugar, uma faixa de
       confiança com 4 fatos verificáveis, sem número inventado;
   (intel) "Midnight Inteligência" com "15% de queda" e "melhor época
       45 dias antes" REMOVIDO — afirmações sem fonte viraram "Como
       funciona" (3 passos, chaves home.how.* já existentes);
   (DealCard) "Voo direto" fixo removido — agora mostra paradas reais.
   A ordem das seções continua vindo de site_settings (painel admin,
   Parte 1 bloqueada): os ids são os mesmos (hero, stats, insights,
   deals, partners, cta). A seção de segurança é renderizada SEMPRE
   após o loop (não depende do painel).
   ──────────────────────────────────────────────────────────────────── */
import { useLocation } from "wouter";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { openMia } from "@/components/MiaDock";
import { useFeaturedDeals } from "@/hooks/use-flights";
import { isDealFareBasisValid } from "@shared/dealManifest";
import { useAirlines } from "@/hooks/use-flights";
import { FlightSearchForm } from "@/components/FlightSearchForm";
import { DealCard } from "@/components/DealCard";
import { DotToggle } from "@/components/fase2/DotToggle";
import { SectorDotBox } from "@/components/fase2/SectorDotBox";
import { HumanPresenceBlock } from "@/components/fase2/HumanPresenceBlock";
import { SEO } from "@/components/SEO";
import { usePublicSettings } from "@/hooks/use-public-settings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  BadgeCheck,
  Compass,
  Globe2,
  Languages,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Wrench,
  Search,
  CreditCard,
  Ticket,
} from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { ContactLanguage } from "@/lib/contact";
import { useUsdBrlRate, useCityWeather, weatherConditionLabel } from "@/lib/live-data";
import {
  formatPackageEndDate,
  formatPackagePrice,
  formatPackageStartDate,
  getPackageImage,
  getPackages,
  isPriceFresh,
} from "@/lib/packages";

/* Fotos de destino já verificadas no repo (Unsplash/Pexels). Destino
   sem foto real verificada usa a foto genérica LOCAL (jato ao pôr do
   sol) — nunca a foto de outro destino como se fosse aquele lugar.
   Correção QA 26/nov: a URL do Unsplash usada antes
   (photo-1436491865332-7a61a109c0f3) retorna 404; Recife (REC,
   photo-1596162391609) também — os dois caem no genérico local. */
const getDestinationImage = (iata?: string) => {
  if (!iata) return "/images/hero-jet-sunset.jpg";
  const code = iata.toUpperCase();
  const mapping: Record<string, string> = {
    GIG: "https://images.unsplash.com/photo-1483729558449-99ef09a8c325?q=80&w=800&auto=format&fit=crop",
    SDU: "https://images.unsplash.com/photo-1483729558449-99ef09a8c325?q=80&w=800&auto=format&fit=crop",
    GRU: "https://images.pexels.com/photos/2529048/pexels-photo-2529048.jpeg?auto=compress&cs=tinysrgb&w=1000&h=625&fit=crop",
    CGH: "https://images.pexels.com/photos/2529048/pexels-photo-2529048.jpeg?auto=compress&cs=tinysrgb&w=1000&h=625&fit=crop",
    MCO: "https://images.unsplash.com/photo-1597466599360-3b9775841aec?q=80&w=800&auto=format&fit=crop",
    LIS: "https://images.unsplash.com/photo-1525207934214-58e69a8f8a3e?q=80&w=800&auto=format&fit=crop",
    CDG: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?q=80&w=800&auto=format&fit=crop",
    EWR: "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?q=80&w=800&auto=format&fit=crop",
    NYC: "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?q=80&w=800&auto=format&fit=crop",
    MIA: "https://images.unsplash.com/photo-1514214246283-d427a95c5d2f?q=80&w=800&auto=format&fit=crop",
  };
  return mapping[code] || "/images/hero-jet-sunset.jpg";
};

export default function Home() {
  const { data: airlines } = useAirlines(500);
  const { t, language } = useI18n();
  const { data: catalogDeals = [], isLoading: dealsLoading } = useFeaturedDeals(language);
  const { data: settings } = usePublicSettings();
  const [, setLocation] = useLocation();

  /* Fase 2 — dot do setor home (suggest-only). Estado na sessão do
     navegador (visitante); desligado = atendimento humano. */
  const [dotEnabled, setDotEnabled] = useState(() => {
    if (typeof window === "undefined") return true;
    return sessionStorage.getItem("fase2:dot:home") !== "off";
  });
  useEffect(() => {
    sessionStorage.setItem("fase2:dot:home", dotEnabled ? "on" : "off");
  }, [dotEnabled]);

  /* Rodada 9 (higiene): câmbio e clima da FONTE ÚNICA (@/lib/live-data),
     a mesma do Toolbox — nunca número fixo/vencido (o "5.04 BRL" e o
     "24°C" da produção). Sem dado ao vivo: "taxa a confirmar" / "clima
     a confirmar", nunca um valor parado como se fosse atual. */
  const { data: usdBrl, isLoading: rateLoading } = useUsdBrlRate();
  const { data: gruWeather, isLoading: gruLoading } = useCityWeather("Sao Paulo");
  const liveRate = usdBrl?.rates?.BRL;
  const rateLine =
    rateLoading
      ? language === "en"
        ? "Loading rate…"
        : language === "es"
          ? "Cargando cotización…"
          : "Carregando cotação…"
      : liveRate
        ? `1 USD = ${new Intl.NumberFormat(language === "en" ? "en-US" : language === "es" ? "es-US" : "pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(liveRate)} BRL${usdBrl?.date ? ` · ${new Intl.DateTimeFormat(language === "en" ? "en-US" : language === "es" ? "es-US" : "pt-BR", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${usdBrl.date}T12:00:00Z`))}` : ""}`
        : language === "en"
          ? "Exchange rate to be confirmed"
          : language === "es"
            ? "Cotización a confirmar"
            : "Taxa a confirmar";
  const gruLine =
    gruLoading
      ? language === "en"
        ? "Loading weather…"
        : language === "es"
          ? "Cargando clima…"
          : "Carregando clima…"
      : gruWeather?.temp
        ? `São Paulo (GRU): ${gruWeather.temp}°C${weatherConditionLabel(gruWeather.condition, language) ? ` · ${weatherConditionLabel(gruWeather.condition, language)}` : ""}`
        : language === "en"
          ? "São Paulo (GRU): weather to be confirmed"
          : language === "es"
            ? "São Paulo (GRU): clima a confirmar"
            : "São Paulo (GRU): clima a confirmar";

  /* Ordem das seções: vem do painel admin (site_settings). Os ids são
     os mesmos de antes — o redesign NÃO quebra o painel. */
  const activeLayout = settings?.mobileLayout || [
    { id: "hero", enabled: true },
    { id: "stats", enabled: true },
    { id: "insights", enabled: true },
    { id: "deals", enabled: true },
    { id: "partners", enabled: true },
    { id: "cta", enabled: true },
  ];

  /* Companhias COM logo, antes de cortar (Parte 3-D). Sem logo, sem
     cartão — nunca ícone genérico de avião no lugar da marca.
     P0 Home (11/dez): a fonte devolve o catálogo alfabético inteiro
     (cargueiras e extintas incluídas) — a vitrine prioriza companhias
     de passageiros reconhecíveis e exclui cargueira/extinta/fonte.
     O texto da seção é honesto: companhias na busca, não "alianças". */
  const PREFERRED_AIRLINES = [
    "UA", "AA", "DL", "LA", "AD", "G3", "CM", "TP", "BA", "AF",
    "LH", "IB", "AC", "B6", "NK", "F9", "AV", "AM", "EK", "QR",
  ];
  const EXCLUDED_AIRLINE_NAMES =
    /duffel|aerologic|aerounion|aeropelican|aeropostal|ernest|cargo|freight/i;
  const airlinesWithLogo = (airlines || [])
    .filter((a) => a.logoUrl && !EXCLUDED_AIRLINE_NAMES.test(a.name))
    .sort((a, b) => {
      const rank = (x: typeof a) => {
        const i = x.iataCode ? PREFERRED_AIRLINES.indexOf(x.iataCode) : -1;
        return i === -1 ? PREFERRED_AIRLINES.length : i;
      };
      return rank(a) - rank(b);
    })
    .slice(0, 12);

  /* Fallback fail-closed (QA 26/nov): quando a API de ofertas não
     responde (preview sem banco → 500), a vitrine mostra os 4 pacotes
     REAIS do packages.json — nunca seção vazia. A API vence quando há
     dados. Preço de pacote é TOTAL p/ 2 (nunca "por pessoa") e pacote
     velho vira "a reconfirmar" sem valor. O botão leva a /pacotes. */
  const dealLang = (language || "pt") as ContactLanguage;
  const packageDeals = getPackages().map((pkg, i) => {
    const fresh = isPriceFresh(pkg);
    return {
      id: 9000 + i,
      pkgId: pkg.id,
      /* Pacote da vitrine sai de Newark, como já é montado no
         PackageCard — a origem aparece no cartão (P0 Home 11/dez). */
      origin: "EWR",
      origin_city: "Newark",
      destination: pkg.destinationCode,
      destination_city: pkg.destination,
      departure_date: formatPackageStartDate(pkg, dealLang),
      return_date: formatPackageEndDate(pkg, dealLang),
      price: fresh ? formatPackagePrice(pkg, dealLang) : t("packages.reconfirm"),
      priceSuffix: fresh ? t("packages.total_for_2") : null,
      price_value: fresh ? pkg.price.amount : null,
      currency: pkg.price.currency,
      airline: "",
      cabin_class: "",
      stops: undefined as number | undefined,
      duration: "",
      title:
        dealLang === "en"
          ? `Package ${pkg.destination}`
          : dealLang === "es"
            ? `Paquete ${pkg.destination}`
            : `Pacote ${pkg.destination}`,
      description: pkg.hotel.name,
      imageUrl: getPackageImage(pkg),
      /* F6 (revisão Léo 11/dez): cartão com foto genérica local leva
         o selo "Foto ilustrativa" (DealCard) — nunca o jato como se
         fosse o destino. Lisboa já usa a foto verificada. */
      illustrative: pkg.image === "generic-sunset-wing",
      booking_url: "",
      created_at: pkg.verifiedAt,
      bookHref: "/pacotes",
    };
  });
  /* Manifesto (vigia 21/dez/2026 10:03): oferta da API só entra com
     base provada e fresca — sem manifesto válido, fail-closed e a
     vitrine cai nos pacotes (que já têm o próprio fail-closed). */
  const basedCatalogDeals = catalogDeals.filter((deal) =>
    isDealFareBasisValid(deal.fare_basis, {
      origin: deal.origin,
      destination: deal.destination,
      departureDate: deal.departure_date,
      returnDate: deal.return_date || null,
      price: deal.price_value,
      currency: deal.currency,
    }),
  );
  /* Cartão fixo do Retiro Terra Santa (22/dez/2026): 28/dez–4/jan,
     nome mantido, preço "a reconfirmar" sem manifesto fresco — ele
     NÃO some quando a API traz ofertas (antes sumia: deals da API
     substituíam todos os pacotes). Faixa própria acima da grade. */
  const retiroDeal = packageDeals.find((d) => d.pkgId === "terra-santa-natal-2026");
  // Faixa própria do Retiro (27/dez/2026): pacote ida-e-volta com
  // total p/ 2 não se mistura na grade dos deals só-ida por pessoa —
  // bases de preço diferentes na mesma grade induzem comparação
  // errada. A grade fica homogênea; o Retiro ganha faixa rotulada.
  const dealsToShow =
    basedCatalogDeals.length > 0
      ? [
          ...basedCatalogDeals.map((deal) => ({
          ...deal,
          title: deal.headline || `${deal.origin} → ${deal.destination}`,
          description: deal.description || "",
          imageUrl: deal.imageUrl || getDestinationImage(deal.destination),
          /* F6: oferta da API sem foto própria que cai no jato
             genérico também leva o selo "Foto ilustrativa". */
          illustrative:
            !deal.imageUrl && getDestinationImage(deal.destination) === "/images/hero-jet-sunset.jpg",
            createdAt: deal.created_at,
          })),
        ].slice(0, 4)
      : packageDeals.filter((d) => d !== retiroDeal);

  /* Faixa de confiança (id "stats"): 4 FATOS verificáveis, nenhum
     número inventado. Substitui "2,400+ / 45+ / 120k / <2s". */
  const trustFacts = [
    { icon: ShieldCheck, text: t("home.trust.f1") },
    { icon: Languages, text: t("home.trust.f2") },
    { icon: BadgeCheck, text: t("home.trust.f3") },
    { icon: MessageCircle, text: t("home.trust.f4") },
  ];

  const howSteps = [
    { icon: Search, title: t("home.how.step1_title"), desc: t("home.how.step1_desc") },
    { icon: CreditCard, title: t("home.how.step2_title"), desc: t("home.how.step2_desc") },
    { icon: Ticket, title: t("home.how.step3_title"), desc: t("home.how.step3_desc") },
  ];

  return (
    <div className="mt-journey min-h-screen overflow-x-hidden font-sans selection:bg-[#FA5F52]/20">
      <SEO title={t("home.search.title")} description={t("home.search.desc")} path="/" />

      {activeLayout.map((section: any) => {
        if (!section.enabled) return null;

        switch (section.id) {
          case "hero":
            // Rodada 6 (26/nov): o bleed (-mt-20) da rodada 5 está
            // SUPERADO — a barra do topo voltou a ser escura e opaca
            // (full-width), então o herói começa ABAIXO dela como
            // antes (padding 24/24 no celular, como na rodada 3).
            return (
              <section key="hero" id="busca" className="relative overflow-hidden bg-[#0B1B3A] pb-2.5 pt-2 md:pb-12 md:pt-8">
                {/* Foto quente em tela cheia (asa ao pôr do sol) + scrim
                    navy: a marca fria sobre a foto quente — a logo fica
                    no header, canto superior direito, intacta. */}
                <div className="absolute inset-0">
                  {/* Foto quente local (jato ao pôr do sol) + scrim navy:
                      a marca fria sobre a foto quente — a logo fica no
                      header, canto superior direito, intacta. Arquivo
                      local: a URL do Unsplash usada antes retornava 404. */}
                  <img
                    src="/images/hero-belem-natal.jpg"
                    alt="Belém, Terra Santa — árvore de Natal na Praça da Manjedoura"
                    className="h-full w-full object-cover object-[72%_center]"
                  />
                  <div className="mt-hero-scrim absolute inset-0" />
                </div>

                <div className="container relative z-10 mx-auto px-4">
                  <div className="mx-auto flex max-w-6xl flex-col items-center text-center">
                    <motion.div
                      initial={{ opacity: 0, y: -20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, ease: "easeOut" }}
                      className="mb-2.5 md:mb-8"
                    >
                      {/* Rodada 3 (26/nov): no celular o selo longo
                          quebrava em 2 linhas dentro da pílula — versão
                          curta só no mobile (badge_short), 10px/0.1em. */}
                      {/* F5 (revisão Léo 11/dez): selo dourado 10–11px
                          sobre o céu claro do herói lia com esforço —
                          fundo navy SÓLIDO na pílula (nada de
                          bg dourado translúcido + blur). */}
                      <Badge className="rounded-full border border-[#E8B65D]/60 bg-[#0B1B3A] px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#E8B65D] md:px-6 md:py-2 md:text-[11px] md:tracking-[0.3em]">
                        <Sparkles className="mr-2 h-3.5 w-3.5 md:mr-3 md:h-4 md:w-4" />
                        <span className="md:hidden">{t("home.hero.badge_short")}</span>
                        <span className="hidden md:inline">{t("home.hero.badge")}</span>
                      </Badge>
                    </motion.div>

                    <motion.h1
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, ease: "easeOut" }}
                      className="font-display max-w-4xl text-[1.625rem] font-extrabold leading-[1.12] tracking-tight text-white sm:text-4xl md:text-5xl md:leading-[1.05]"
                    >
                      {/* Título decidido pelo dono (26/nov, opção C) — o
                          locale manda: o site_settings do banco ainda
                          guarda o título legado em inglês ("Find Your
                          Next Adventure") e ele NÃO pode vencer.
                          Rodada 3 (26/nov): 48px no celular = 3 linhas
                          e o herói dominando a tela (print do dono no
                          Galaxy S26 FE) — 32px (2rem, ~44% dos 72px do
                          desktop; proporção 40–50% recomendada pelo
                          Gemini) e leading 1.1; desktop intacto. */}
                      {t("home.hero.title")}
                    </motion.h1>
                    <motion.p
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.05, duration: 0.3, ease: "easeOut" }}
                      className="mt-2 max-w-2xl text-xs font-medium leading-snug text-white mt-hero-subtitle md:mt-3 md:text-base md:leading-normal"
                    >
                      {/* Idem: o subtítulo legado do banco ("Best prices
                          on flights worldwide.") não pode vencer. */}
                      {t("home.hero.desc")}
                    </motion.p>

                    <motion.div
                      initial={{ opacity: 0, y: 40 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.05, duration: 0.3, ease: "easeOut" }}
                      className="mt-3.5 w-full md:mt-10"
                    >
                      <FlightSearchForm className="hover:shadow-blue-500/5 transition-shadow duration-700" />
                    </motion.div>

                    <p className="mt-provenance mt-6 !text-slate-300">
                      <BadgeCheck className="h-4 w-4 text-[#E8B65D]" />
                      {t("home.search.tag")}
                    </p>

                    {settings?.promotionalBanner && (
                      <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1, duration: 0.3, ease: "easeOut" }}
                        className="mt-12 w-full max-w-4xl"
                      >
                        {/* Royal único (vigia 21/dez 20:03): faixa
                            dourada/creme com tinta branca por cima
                            era ilegível — painel royal, filete
                            dourado, botão dourado com tinta navy. */}
                        <div className="relative overflow-hidden rounded-[5px] border border-amber-400/40 bg-[#0a1f4d] p-8 shadow-2xl md:p-10">
                          <div className="relative z-10 flex flex-col items-center justify-between gap-6 md:flex-row">
                            <div className="text-center md:text-left">
                              <h3 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-white md:text-3xl">
                                {settings.promotionalBanner}
                              </h3>
                            </div>
                            <Button
                              onClick={() => setLocation("/pacotes")}
                              className="h-14 shrink-0 rounded-[5px] bg-amber-400 px-8 text-[12px] font-extrabold uppercase tracking-widest text-[#0a1f4d] shadow-xl transition-transform hover:scale-105 hover:bg-amber-300 active:scale-95"
                            >
                              {t("nav.packages")} <ArrowRight className="ml-2 h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </div>
                </div>
              </section>
            );

          case "stats":
            return (
              <section key="stats" className="relative z-10 py-10 md:py-14">
                <div className="container mx-auto max-w-6xl px-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {trustFacts.map((fact, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-4 rounded-[24px] border border-[#101E42]/10 bg-white p-6 shadow-[0_16px_36px_rgba(15,23,42,0.06)]"
                      >
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0B1B3A] text-[#E8B65D]">
                          <fact.icon className="h-6 w-6" />
                        </div>
                        <p className="text-[14px] font-bold leading-snug text-[#101E42]">{fact.text}</p>
                      </div>
                    ))}
                  </div>
                  {/* Fase 2 (H1) — presença humana: quem cuida, canal,
                      caminho p/ o presidente. Tempo de resposta:
                      "a confirmar" (nenhum número verificado). */}
                  <HumanPresenceBlock />
                </div>
              </section>
            );

          case "insights":
            return (
              <section key="insights" className="relative z-10 scroll-mt-[76px] md:scroll-mt-[88px] py-8 md:py-12">
                <div className="container mx-auto max-w-6xl px-4">
                  <div className="mb-12 max-w-2xl">
                    <span className="mt-eyebrow mt-eyebrow--navy rounded-[5px] border border-amber-400/40 bg-[#0a1f4d] px-3 py-1.5 text-amber-300">
                      <Compass className="h-4 w-4" />
                      {t("home.how.title")}
                    </span>
                    <h2 className="font-display mt-2 text-2xl font-extrabold leading-[1.1] tracking-tight md:text-4xl">
                      {t("home.how.subtitle")}
                    </h2>
                    <div className="mt-gold-rule mt-6" />
                  </div>

                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    {howSteps.map((step, i) => (
                      <div key={i} className="mt-card rounded-[32px] p-8">
                        <div className="mb-6 flex items-center justify-between">
                          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FBF7EF] text-[#3D4EAB]">
                            <step.icon className="h-7 w-7" />
                          </div>
                          <span className="font-display text-5xl font-extrabold text-[#101E42]/10">
                            0{i + 1}
                          </span>
                        </div>
                        <h3 className="font-display text-xl font-extrabold tracking-tight">{step.title}</h3>
                        <p className="mt-3 text-[15px] font-medium leading-relaxed text-[#3D4A6B]">{step.desc}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 grid grid-cols-1 gap-6">
                    {/* Mia neutra (ordem do dono, 29/nov/2026): card da
                        assistente removido — sem entrada na interface. */}
                    {/* Ferramentas — link honesto p/ /toolbox. SEM valores
                        fixos de clima/câmbio (Parte 3-E): nada aqui finge
                        ser dado ao vivo. */}
                    <div className="mt-card rounded-[32px] p-8 md:p-10">
                      <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FBF7EF] text-[#E58B48]">
                        <Wrench className="h-7 w-7" />
                      </div>
                      <h3 className="font-display text-2xl font-extrabold leading-tight tracking-tight md:text-3xl">
                        {t("home.toolbox.title")}
                      </h3>
                      <p className="mt-4 text-[15px] font-medium leading-relaxed text-[#3D4A6B]">
                        {t("home.toolbox.desc")}
                      </p>
                      {/* Rodada 9: dados AO VIVO da fonte única — câmbio
                          Frankfurter + clima de GRU. Sem dado: texto
                          honesto ("a confirmar"), nunca número fixo. */}
                      <div className="mt-5 space-y-1 rounded-2xl bg-[#FBF7EF] p-4 text-[13px] font-bold leading-relaxed text-[#3D4A6B]">
                        <p>{rateLine}</p>
                        <p>{gruLine}</p>
                      </div>
                      <Button
                        onClick={() => setLocation("/toolbox")}
                        className="mt-8 h-14 rounded-2xl bg-[#0B1B3A] px-8 text-[12px] font-extrabold uppercase tracking-widest text-white transition-transform hover:scale-105 active:scale-95"
                      >
                        {t("home.toolbox.access")} <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              </section>
            );

          case "deals":
            return (
              <section key="deals" className="relative z-10 scroll-mt-[76px] md:scroll-mt-[88px] overflow-hidden bg-[#0B1B3A] py-10 md:py-16">
                <div className="container mx-auto max-w-6xl px-4">
                  <div className="mb-12 flex flex-col gap-6 md:mb-16 md:flex-row md:items-end md:justify-between">
                    <div className="max-w-2xl">
                      <Badge className="mb-6 rounded-full border border-[#E8B65D]/30 bg-[#E8B65D]/10 px-5 py-2 text-[11px] font-extrabold uppercase tracking-[0.3em] text-[#E8B65D]">
                        <Globe2 className="mr-2 h-4 w-4" />
                        {t("home.deals.badge")}
                      </Badge>
                      <h2 className="font-display text-5xl font-extrabold leading-[0.95] tracking-tight text-white md:text-6xl">
                        {t("home.deals.title")}
                      </h2>
                      <p className="mt-5 text-base font-medium leading-relaxed text-slate-300 md:text-lg">
                        {t("home.deals.desc")}
                      </p>
                    </div>
                    <Button
                      onClick={() => setLocation("/pacotes")}
                      variant="outline"
                      className="h-14 shrink-0 rounded-2xl border-white/20 bg-transparent px-8 text-[12px] font-extrabold uppercase tracking-widest text-white hover:bg-white/10 hover:text-white"
                    >
                      {t("nav.packages")} <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </div>

                  {/* Fase 2 (H3) — dot do setor home: sugere destino e
                      preenche o formulário de busca; o cliente confirma
                      apertando Buscar. Desligado = atendimento humano. */}
                  <div className="mb-8 flex flex-col items-start gap-4">
                    <DotToggle sector="home" enabled={dotEnabled} onChange={setDotEnabled} />
                    {dotEnabled ? (
                      <SectorDotBox sector="home" />
                    ) : (
                      <p className="text-[13px] font-medium leading-relaxed text-slate-300">
                        {t("fase2.dot.off")}
                      </p>
                    )}
                  </div>

                  {retiroDeal && !dealsLoading && (
                    <div className="mb-8">
                      <p className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.3em] text-[#E8B65D]">
                        {t("packages.badge")}
                      </p>
                      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
                        <DealCard deal={retiroDeal} />
                        <p className="self-center text-sm font-medium leading-relaxed text-slate-300 md:col-span-1 lg:col-span-3">
                          {t("packages.footer_note")}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
                    {dealsLoading ? (
                      Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="h-[430px] animate-pulse rounded-[32px] bg-white/5" />
                      ))
                    ) : dealsToShow.length > 0 ? (
                      dealsToShow.map((deal) => <DealCard key={deal.id} deal={deal} />)
                    ) : (
                      <div className="col-span-full rounded-[32px] border border-dashed border-white/15 py-24 text-center">
                        <p className="text-[12px] font-extrabold uppercase tracking-widest text-slate-400">
                          {t("home.deals.empty")}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Procedência das ofertas: a fonte e a data ficam
                      visíveis na página (Cân. XXII). */}
                  <p className="mt-provenance mt-10 !text-slate-400">
                    <BadgeCheck className="h-4 w-4 text-[#E8B65D]" />
                    {t("home.deals.provenance")}
                  </p>
                </div>
              </section>
            );

          case "partners":
            /* Fail-closed (QA 26/nov): sem logo de companhia, sem seção
               — a API de companhias volta vazia no preview (sem banco).
               Nunca prometer uma rede vazia. */
            if (airlinesWithLogo.length === 0) return null;
            return (
              <section key="partners" className="relative z-10 py-20 md:py-24">
                <div className="container mx-auto max-w-6xl px-4">
                  <div className="mb-12 text-center md:mb-16">
                    <Badge
                      variant="outline"
                      className="mb-6 rounded-full border-[#101E42]/10 px-5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.3em] text-[#6B7594]"
                    >
                      {t("home.stats.network")}
                    </Badge>
                    <h2 className="font-display text-4xl font-extrabold uppercase tracking-tight md:text-5xl">
                      {t("home.stats.alliance_title")}
                    </h2>
                    <p className="mx-auto mt-5 max-w-xl text-base font-medium leading-relaxed text-[#3D4A6B] md:text-lg">
                      {t("home.stats.alliance_desc")}
                    </p>
                  </div>
                  {airlinesWithLogo.length > 0 ? (
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
                      {airlinesWithLogo.map((airline) => (
                        <div
                          key={airline.id}
                          className="flex flex-col items-center gap-4 rounded-[24px] border border-[#101E42]/10 bg-white p-6 transition-all hover:border-[#E8B65D]/60 hover:shadow-lg"
                        >
                          <div className="mt-logo-chip flex h-12 w-full items-center justify-center rounded-[5px] px-2">
                            <img
                              src={airline.logoUrl!}
                              alt={airline.name}
                              className="h-full w-auto object-contain"
                              loading="lazy"
                            />
                          </div>
                          <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#6B7594]">
                            {airline.name}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-center text-[12px] font-extrabold uppercase tracking-widest text-[#6B7594]">
                      {t("home.airlines.tag_alt")}
                    </p>
                  )}
                </div>
              </section>
            );

          case "cta":
            return (
              <section key="cta" className="relative z-10 scroll-mt-[76px] md:scroll-mt-[88px] overflow-hidden py-10 md:py-14">
                <div className="container mx-auto max-w-6xl px-4">
                  {/* Royal único (vigia 21/dez 20:03): o degradê
                      dourado→creme deixava "SAIBA COMO FUNCIONA"
                      branco sobre creme, quase ilegível. */}
                  <div className="relative overflow-hidden rounded-[5px] border border-amber-400/40 bg-gradient-to-br from-[#123a8f] to-[#0a1f4d] p-8 text-center shadow-2xl md:p-16">
                    <Badge className="mb-8 rounded-[5px] bg-amber-400 px-6 py-2 text-[11px] font-extrabold uppercase tracking-[0.3em] text-[#0a1f4d]">
                      {t("home.stats.ready")}
                    </Badge>
                    <h2 className="font-display mx-auto max-w-3xl text-3xl font-extrabold leading-[1.05] tracking-tight text-white md:text-5xl">
                      {section.props?.title || t("home.cta.title")}
                    </h2>
                    <p className="mx-auto mt-6 max-w-2xl text-base font-bold leading-relaxed text-slate-200 md:text-xl">
                      {section.props?.subtitle || t("home.cta.subtitle")}
                    </p>
                    <div className="mt-12 flex flex-col items-center justify-center gap-4 sm:flex-row">
                      {/* Correção do presidente (11/dez 23:28): WhatsApp
                          só no contato essencial (rodapé). O fluxo
                          principal da home é a MIA, página própria. */}
                      <Button
                        className="flex h-16 items-center justify-center gap-3 rounded-[5px] bg-amber-400 px-10 text-[13px] font-extrabold uppercase tracking-widest text-[#0a1f4d] transition-transform hover:scale-105 hover:bg-amber-300 active:scale-95"
                        onClick={openMia}
                      >
                        {t("home.cta.mia_button")}
                        <MessageCircle className="h-5 w-5" />
                      </Button>
                      <Button
                        variant="outline"
                        className="h-16 rounded-[5px] border-white/40 bg-white/10 px-10 text-[13px] font-extrabold uppercase tracking-widest text-white backdrop-blur transition-all hover:scale-105 hover:bg-white/20 hover:text-white active:scale-95"
                        onClick={() => setLocation("/senior")}
                      >
                        {t("home.senior.btn")}
                      </Button>
                    </div>
                  </div>
                </div>
              </section>
            );

          default:
            return (
              <section
                key={section.id}
                className={cn("relative z-10 overflow-hidden", section.style?.paddingY || "py-20")}
              >
                {section.props?.imageUrl && (
                  <div className="absolute inset-0 z-0">
                    <img src={section.props.imageUrl} className="h-full w-full object-cover opacity-20" alt="" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B1B3A] via-[#0B1B3A]/60 to-transparent" />
                  </div>
                )}
                <div className="container relative z-10 mx-auto max-w-4xl px-4">
                  <motion.div
                    initial={{ opacity: 0, y: 30 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    className={cn(
                      "flex flex-col rounded-[48px] border border-[#101E42]/10 bg-white p-12 shadow-2xl md:p-24",
                      section.style?.textAlign === "center" ? "items-center text-center" : "items-start text-left",
                    )}
                  >
                    <h2 className="font-display mb-8 text-4xl font-extrabold leading-none tracking-tight md:text-6xl">
                      {section.props?.title || section.label}
                    </h2>
                    <p className="mb-12 max-w-2xl text-lg font-medium leading-relaxed text-[#3D4A6B] md:text-2xl">
                      {section.props?.subtitle}
                    </p>
                    {section.props?.buttonText && (
                      <Button className="h-16 rounded-[24px] bg-[#0B1B3A] px-12 text-[13px] font-extrabold uppercase tracking-widest text-white shadow-2xl transition-all hover:scale-105 active:scale-95">
                        {section.props.buttonText}
                      </Button>
                    )}
                  </motion.div>
                </div>
              </section>
            );
        }
      })}

      {/* Seção de segurança — página separada /seguranca (decisão do
          dono, 26/nov/2026), não seção na home. */}
    </div>
  );
}
