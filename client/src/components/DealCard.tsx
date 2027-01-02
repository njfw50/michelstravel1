/* ────────────────────────────────────────────────────────────────────
   DealCard — cartão de oferta da home.
   Correções Parte 3 + Código Canônico:
   - "Voo direto" fixo REMOVIDO: as paradas exibidas são as reais
     (stops da API). Sem stops na resposta, a linha some — nunca
     afirma o que não sabe (Cân. XXIII, fail-closed).
   - Procedência visível (Cân. XXII): "Verificado em [data]" a partir
     de created_at da oferta.
   - Preço como herói (MT-VISUAL-001), texto branco só sobre scrim.
   Rodada 10 (29/nov/2026, auditoria ChatGPT): o clique abre a busca
   no MESMO tipo de viagem que o preço do card — ver
   @/lib/deal-search (tripType explícito; sem volta = só ida, com
   volta = ida e volta com a data do card). E o card mostra a data de
   volta quando existe, para ida e volta não parecer só ida.
   ──────────────────────────────────────────────────────────────────── */
import { motion } from "framer-motion";
import { BadgeCheck, Calendar, MapPin, Plane, ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";
import { useI18n } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";
import { buildDealSearchHref } from "@/lib/deal-search";

interface DealCardProps {
  deal: {
    id: number;
    title: string;
    description: string;
    origin: string;
    destination: string;
    origin_city: string;
    destination_city: string;
    price: string;
    airline: string;
    departure_date: string;
    /* Data de volta: vazia = só ida. As ofertas automáticas são
       precificadas só de ida (deals-automation, tripType one-way) —
       o card NÃO pode parecer ida e volta. */
    return_date?: string;
    imageUrl?: string;
    stops?: number;
    duration?: string;
    /* Fase 0 (A13): nº de dias entre ida e volta (null = só ida ou
       sem datas). O card formata no idioma com home.deals.days. */
    duration_days?: number | null;
    createdAt?: string;
    /* Opcionais do fallback de pacotes (home): sufixo do preço
       (pacote = total p/ 2, nunca "por pessoa"; null = sem sufixo,
       ex.: "a reconfirmar") e destino do botão ("/pacotes" em vez
       da busca de voos). Ausentes, o cartão se comporta como antes. */
    priceSuffix?: string | null;
    bookHref?: string;
    /* Fase 2 — origem do preço (fornecedor parceiro) + porquê. Ausentes,
       o cartão mostra só a data de verificação, nunca inventa. */
    priceSource?: "duffel" | "taap";
    priceWhy?: string;
    /* F6 (revisão Léo 11/dez): foto genérica local (jato) no lugar
       da foto real do destino — o cartão marca "Foto ilustrativa". */
    illustrative?: boolean;
  };
}

export function DealCard({ deal }: DealCardProps) {
  const [, setLocation] = useLocation();
  const { language, t } = useI18n();

  // Generic fallback image when the deal's image URL is dead — arquivo
  // local (jato ao pôr do sol). A URL do Unsplash usada antes
  // (photo-1436491865332-7a61a109c0f3) retorna 404 (QA 26/nov).
  const FALLBACK_IMAGE = "/images/hero-jet-sunset.jpg";

  const handleBook = () => {
    // Pacote da vitrine: o botão leva a /pacotes (o CTA de verdade é
    // o WhatsApp do cartão do pacote), não à busca de voos.
    if (deal.bookHref) {
      setLocation(deal.bookHref);
      return;
    }
    // Navigate to search with these params prefilled — no MESMO tipo
    // de viagem que o preço do card (Rodada 10, @/lib/deal-search):
    // sem volta = só ida (tripType=one-way); com volta = ida e volta
    // com a data de volta do card. Antes, sem tripType na URL, a busca
    // caía no padrão implícito — funcionava por acidente no só ida e
    // errava no ida e volta (abria só ida).
    setLocation(buildDealSearchHref(deal));
  };

  /* Rodada 9 (higiene): a oferta é SÓ IDA quando é voo (sem bookHref
     de pacote) e não há data de volta — os preços automáticos são
     precificados só de ida e o card parecia ida e volta. O preço é
     "a partir de": é a menor tarifa encontrada, não um preço fechado.
     Sem data de volta, não afirmar ida e volta (fail-closed). */
  const isFlightDeal = !deal.bookHref;
  const isOneWay = isFlightDeal && !deal.return_date;
  const oneWayLabel =
    language === "en" ? "One-way" : language === "es" ? "Solo ida" : "Só ida";
  const fromLabel =
    language === "en" ? "From" : language === "es" ? "Desde" : "A partir de";

  /* Paradas reais, não promessa: 0 = direto; 1+ = contagem; ausente =
     linha omitida (não afirmar o que a API não disse). */
  const stopsLabel =
    deal.stops == null
      ? null
      : deal.stops === 0
        ? t("flight.direct")
        : deal.stops === 1
          ? t("home.deals.stops_one")
          : t("home.deals.stops_many", { count: deal.stops });

  /* Fase 0 (A13): duração em dias, no idioma do card; sem dias e
     sem texto guardado, a linha some (nunca "Varia"). */
  // Duração ISO da API ("PT10H55M") nunca crua pro cliente: 10h55
  // (vigia 18/dez 14h). Formato desconhecido some (fail-closed).
  const fmtDuration = (raw?: string) => {
    if (!raw) return null;
    const m = raw.match(/^PT(?:(\d+)H)?(?:(\d+)M)?$/);
    if (!m) return /^\d+h(\d{2})?$/.test(raw) ? raw : null;
    const h = Number(m[1] || 0), min = Number(m[2] || 0);
    return min ? `${h}h${String(min).padStart(2, "0")}` : `${h}h`;
  };
  const fmtDealDate = (raw?: string) => {
    if (!raw) return raw;
    const d = new Date(`${raw.slice(0, 10)}T12:00:00`);
    return Number.isNaN(d.getTime()) ? raw : new Intl.DateTimeFormat(
      language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR",
      { day: "numeric", month: "short", year: "numeric" }).format(d);
  };
  const durationLabel =
    deal.duration_days != null
      ? t("home.deals.days", { count: deal.duration_days })
      : fmtDuration(deal.duration);

  /* P0 Home (11/dez): a oferta mostra DE ONDE sai — sem origem, o
     "a partir de" não dá para avaliar. Sem origem na fonte, a linha
     some (fail-closed, nunca inventar). */
  const originLabel = deal.origin_city
    ? deal.origin && deal.origin !== deal.origin_city
      ? `${deal.origin_city} (${deal.origin})`
      : deal.origin_city
    : deal.origin || null;
  const destinationLabel = deal.destination_city
    ? deal.destination && deal.destination !== deal.destination_city
      ? `${deal.destination_city} (${deal.destination})`
      : deal.destination_city
    : deal.destination || null;
  /* P0 Home (11/dez): a fonte de busca (Duffel) não é companhia
     aérea — nunca exibir como operadora do voo. */
  const airlineLabel =
    deal.airline && !/duffel/i.test(deal.airline) ? deal.airline : null;

  const verifiedDate = deal.createdAt
    ? new Intl.DateTimeFormat(language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date(deal.createdAt))
    : null;

  return (
    <motion.div whileHover={{ y: -8 }} className="h-full">
      <Card className="group flex h-full flex-col overflow-hidden rounded-[22px] border border-[#101E42]/10 bg-white shadow-[0_12px_28px_-10px_rgba(15,23,42,0.14)] transition-all duration-500 hover:shadow-[0_24px_48px_-14px_rgba(15,23,42,0.22)]">
        {/* Image Section - Fixed Aspect Ratio */}
        <div className="relative aspect-[21/9] sm:aspect-[16/9] overflow-hidden">
          <img
            src={deal.imageUrl || FALLBACK_IMAGE}
            alt={deal.destination_city}
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={(e) => {
              if (e.currentTarget.src !== FALLBACK_IMAGE) e.currentTarget.src = FALLBACK_IMAGE;
            }}
          />
          <div className="mt-photo-scrim absolute inset-0" />

          <div className="absolute left-4 top-4">
            <Badge className="rounded-full border border-white/20 bg-slate-950/70 px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest text-white shadow-sm backdrop-blur-md">
              {t("home.deals.badge")}
            </Badge>
          </div>

          <div className="absolute inset-x-5 bottom-4">
            <div className="mb-1 flex items-center gap-1.5 opacity-90">
              <MapPin className="h-3.5 w-3.5 text-[#E8B65D]" />
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-white/90">
                {deal.destination_city || deal.destination}
              </p>
            </div>
            <h3 className="font-display line-clamp-2 text-xl font-extrabold leading-tight tracking-tight text-white">
              {deal.title}
            </h3>
          </div>
        </div>

        {/* Content Section - Flexible but balanced */}
        <div className="flex flex-1 flex-col justify-between p-4">
          {/* F6 (revisão Léo 11/dez): foto genérica local — nunca o jato
              passado como se fosse o destino. Legenda no corpo do cartão
              (o selo absoluto no topo-direito colidia com o selo
              "Oportunidades em destaque" no desktop 4 colunas). */}
          {deal.illustrative && (
            <p className="mb-3 text-[10px] font-extrabold uppercase tracking-widest text-[#6B7594]">
              {t("home.deals.illustrative")}
            </p>
          )}
          <div>
            <div className="mb-4 min-w-0">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#6B7594]">
                  {t("home.board.col_price")}
                </span>
                {isOneWay && (
                  <span className="shrink-0 whitespace-nowrap rounded-full border border-[#3D4EAB]/25 bg-[#3D4EAB]/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#3D4EAB]">
                    {oneWayLabel}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                {isFlightDeal && (
                  <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#6B7594]">
                    {fromLabel}
                  </span>
                )}
                <span className="mt-price text-[24px] leading-none">
                  {language === "en" ? deal.price : deal.price.replace(/^USD\s+/i, "US$ ")}
                </span>
                {deal.priceSuffix !== null && (
                  <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#6B7594]">
                    {deal.priceSuffix ?? t("home.board.per_person")}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2 border-t border-[#101E42]/10 pt-3">
              {originLabel && destinationLabel && (
                <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-tight text-[#3D4A6B]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#3D4EAB]" />
                  <span>
                    {t("home.deals.departing_from")} {originLabel} → {destinationLabel}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-tight text-[#3D4A6B]">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-[#3D4EAB]" />
                <span>
                  {t("search.departure")}: {fmtDealDate(deal.departure_date)}
                </span>
              </div>
              {/* Rodada 10: com data de volta, o card mostra a volta —
                  sem ela, ida e volta pareceria só ida (o inverso do
                  problema da auditoria). Sem volta, só a ida + o selo
                  "Só ida" ao lado do preço. */}
              {deal.return_date && (
                <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-tight text-[#3D4A6B]">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-[#3D4EAB]" />
                  <span>
                    {t("search.return")}: {fmtDealDate(deal.return_date)}
                  </span>
                </div>
              )}
              {stopsLabel && (
                <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-tight text-[#3D4A6B]">
                  <Plane className="h-3.5 w-3.5 shrink-0 text-[#3D4EAB]" />
                  <span>{stopsLabel}</span>
                  {durationLabel && <span className="text-[#6B7594]">· {durationLabel}</span>}
                </div>
              )}
              {airlineLabel && (
                <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-tight text-[#3D4A6B]">
                  <Plane className="h-3.5 w-3.5 shrink-0 text-[#3D4EAB]" />
                  <span>{airlineLabel}</span>
                </div>
              )}
              {verifiedDate && (
                <p className="mt-provenance pt-1">
                  <BadgeCheck className="h-3.5 w-3.5 text-[#128C4A]" />
{t("home.deals.verified_on", { date: verifiedDate })}
                </p>
              )}
              {/* Fase 2 — porquê do preço, só quando a fonte traz o dado (M21). */}
              {(deal.priceWhy || deal.priceSource) && (
                <p className="pt-1 text-[12px] font-bold leading-relaxed text-[#3D4A6B]">
                  {deal.priceWhy ?? t("fase2.price.why_unknown")}
                </p>
              )}
            </div>
          </div>

          <Button
            onClick={handleBook}
            className="mt-cta-coral mt-3.5 h-11 w-full rounded-xl text-[12px] font-extrabold uppercase tracking-widest transition-all hover:scale-[1.02] active:scale-95"
          >
            {t("home.deals.btn_open")}
            <ArrowRight className="ml-2 h-3.5 w-3.5" />
          </Button>
        </div>
      </Card>
    </motion.div>
  );
}
