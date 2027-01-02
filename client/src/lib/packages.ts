/* ────────────────────────────────────────────────────────────────────
   PACOTES — camada de dados da vitrine /pacotes.
   Código Canônico: Cân. XXII (procedência — todo preço tem fonte e
   data de verificação) · Cân. XXIII (fail-closed — preço sem
   verificação fresca NUNCA é exibido como atual) · Cân. XIX
   (integridade das referências) · Cân. I (auditoria: a data de
   verificação fica visível na página, não escondida no código).

   REGRA DE FRESCOR (documentada em docs/packages-daily-refresh.md):
   um preço só é exibido quando foi verificado no fornecedor parceiro há no máximo
   MAX_FRESH_HOURS = 36 horas (regra de frescor; verifiedAt sem hora
   é lido como 00:00 do dia, fail-closed). Fora disso o cartão mostra "Preço a
   reconfirmar" SEM o valor — nunca preço velho como se fosse atual.
   A rotina diária (recheck fornecedor parceiro → atualizar packages.json →
   republicar) mantém a vitrine fresca; sem ela, a vitrine esvazia
   sozinha. Isso é proposital: é melhor não vender do que vender
   com preço mentiroso. Recheck sem hora registrada (ex.: 27/dez/2026)
   fica sem manifesto e nasce "a reconfirmar" — nunca carimbar
   verified_at/manifesto sem a hora real da cotação; a rotina exige
   data+hora e o gerador (docs/packages-daily-refresh.md).
   ──────────────────────────────────────────────────────────────────── */
import packagesData from "@/data/packages.json";
import { normalizeRetiroTerraSanta, withCalculatedNights } from "@shared/retiroTerraSanta";
import {
  isPriceManifestValid,
  packageManifestSubject,
  type PriceManifest,
} from "@shared/priceManifest";
import { buildWhatsAppHref, buildWhatsAppMessage } from "@/lib/contact";
import type { ContactLanguage } from "@/lib/contact";

export interface PackageHotel {
  name: string;
  stars: number;
  rating: number;
  ratingScale: number;
}

export interface TravelPackage {
  id: string;
  destination: string;
  destinationCode: string;
  destinationCountry: string;
  dates: { start: string; end: string }; // ISO yyyy-MM-dd
  nights: number;
  travelers: number;
  hotel: PackageHotel;
  price: { amount: number; currency: string };
  /* Total alternativo verificado (com mala despachada ou volta
     direta, conforme priceAlternativeKind) — mesma verificação. */
  priceAlternative?: { amount: number; currency: string };
  priceAlternativeKind?: "checked-bag" | "direct-return";
  compositionNote?: string;
  verifiedAt: string; // ISO yyyy-MM-dd — data da verificação no fornecedor parceiro
  verifiedSource: string;
  /* Manifesto de preço por item (fonte/data/hash, lote 22/dez/2026):
     sem manifesto válido e fresco, o preço não é exibido. */
  manifest?: PriceManifest | null;
  /* Comissão exibida pelo fornecedor coligado (30/dez/2026):
     sem comissão registrada >0, preço não é exibível. */
  commission?: { amount: number; currency: string } | null;
  image: string;
  imageNote?: string;
  nightsNote?: string;
}

/** Janela de frescor do preço: 36 horas (regra de frescor).
 *  verifiedAt sem hora é lido como início do dia (00:00) — sem
 *  hora registrada, o frescor não é presumido: fail-closed. */
export const MAX_FRESH_HOURS = 36;
export const MAX_FRESH_DAYS = 2;

/* Intenção: a idade do preço é contada em DIAS CORRIDOS (data de hoje
   menos data de verificação), não em horas — porque o JSON registra a
   data, não a hora, da verificação. Um pacote verificado ontem tem 1
   dia; verificado há 3 dias já é velho demais para exibir preço. */
export function daysSinceVerified(pkg: TravelPackage, now: Date = new Date()): number {
  const verified = new Date(/\d{4}-\d{2}-\d{2}$/.test(pkg.verifiedAt) ? `${pkg.verifiedAt}T12:00:00` : pkg.verifiedAt);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  return Math.floor((today.getTime() - verified.getTime()) / 86_400_000);
}

/* Intenção: fail-closed. Só há preço exibível quando a verificação é
   fresca. Qualquer dúvida (data ausente, inválida ou velha) devolve
   falso — o cartão cai para o estado "a reconfirmar". */
export function isPriceFresh(pkg: TravelPackage, now: Date = new Date()): boolean {
  /* Gate do manifesto (22/dez/2026): preço só com manifesto por item
     válido — fonte honesta, verificação fresca (≤36h) e hash que
     confere com id/destino/datas/preço. Sem manifesto, com hash
     quebrado (troca sem registro) ou vencido: fail-closed. */
  if (!(pkg.commission && pkg.commission.amount > 0)) return false;
  return isPriceManifestValid(
    pkg.manifest,
    {
      subject: packageManifestSubject(pkg),
      price: pkg.price?.amount,
      currency: pkg.price?.currency,
    },
    now,
  );
}

/* Vigia 21/dez/2026 10:03: sem hotel NOMEADO não há estrela nem
   nota — "hotel a confirmar" com 5★/8,6 é afirmação sem lastro. */
export function hasNamedHotel(pkg: TravelPackage): boolean {
  const name = (pkg.hotel?.name || "").trim();
  return (
    !!name &&
    !/a confirmar|to confirm|por confirmar|confirmar na cota/i.test(name) &&
    pkg.hotel.stars > 0 &&
    pkg.hotel.rating > 0
  );
}

export function getPackages(): TravelPackage[] {
  // Noites sempre calculadas das datas (22/dez/2026), em todo o
  // fluxo: cartão, ordenação, comparação e mensagem de cotação leem
  // pkg.nights já calculado aqui, nunca o campo fixo do JSON.
  return normalizeRetiroTerraSanta(
    (packagesData as { packages: TravelPackage[] }).packages,
  ).map(withCalculatedNights);
}

/* Intenção: formatar dinheiro como o cliente lê — US$ 2.130,40 em PT,
   $2,130.40 em EN — sem nunca arredondar ou "a partir de" inventado.
   O valor exibido é o total para 2 pessoas, como verificado. */
export function formatPackagePrice(pkg: TravelPackage, language: string): string {
  const locale = language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: pkg.price.currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(pkg.price.amount);
}

/* Intenção: datas legíveis no idioma do cliente ("10–17 jan 2027"),
   sempre a partir das datas ISO do JSON — nunca texto digitado. */
export function formatPackageDates(pkg: TravelPackage, language: string): string {
  const locale = language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR";
  const start = new Date(`${pkg.dates.start}T12:00:00`);
  const end = new Date(`${pkg.dates.end}T12:00:00`);
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  const dayMonth = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
  const full = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" });
  if (sameMonth) {
    const startDay = new Intl.DateTimeFormat(locale, { day: "numeric" }).format(start);
    return `${startDay}–${dayMonth.format(end)} ${start.getFullYear()}`;
  }
  return `${full.format(start)} – ${full.format(end)}`;
}

/* Intenção: só a data de ida ("10 jan 2027"), para os cartões de
   oferta da home — a faixa completa vai em formatPackageDates. */
export function formatPackageStartDate(pkg: TravelPackage, language: string): string {
  const locale = language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR";
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(`${pkg.dates.start}T12:00:00`),
  );
}

/* Rodada 11 (defeito d): a volta do pacote ia em ISO cru ("2027-01-12")
   p/ o card de oferta da home, enquanto a ida já vinha formatada —
   o card mostrava "IDA: 10 jan 2027 / VOLTA: 2027-01-12". Espelho
   de formatPackageStartDate p/ a data de fim. */
export function formatPackageEndDate(pkg: TravelPackage, language: string): string {
  const locale = language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR";
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(`${pkg.dates.end}T12:00:00`),
  );
}

export function formatVerifiedDate(pkg: TravelPackage, language: string): string {
  const locale = language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR";
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(/\d{4}-\d{2}-\d{2}$/.test(pkg.verifiedAt) ? `${pkg.verifiedAt}T12:00:00` : pkg.verifiedAt),
  );
}

export function formatPackageAlternativePrice(pkg: TravelPackage, language: string): string | null {
  if (!pkg.priceAlternative) return null;
  const locale = language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: pkg.priceAlternative.currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(pkg.priceAlternative.amount);
}

/* Intenção: fotos SÓ das fontes já verificadas no repo (Unsplash /
   Pexels usados na Home). Destino sem foto real verificada usa a foto
   genérica local (jato ao pôr do sol) — nunca a foto de outro destino
   passada como se fosse aquele lugar (FACT_LOCK).
   Correção QA 26/nov: a URL do Unsplash usada antes
   (photo-1436491865332-7a61a109c0f3) retorna 404 — a foto genérica
   agora é um arquivo local (Unsplash photo-1474302770737, jato ao
   pôr do sol, verificado 200 + visto), para nunca mais quebrar. */
/* Regra do presidente 18/dez/2026: cada pacote com foto do ponto
   turístico famoso da região, conferida visualmente (orientação
   certa), arquivo local — nunca foto genérica de avião repetida.
   Lisboa: Castelo de São Jorge/rio Tejo. Orlando: Castelo da
   Cinderela. Porto: Ponte D. Luís I/Ribeira (Unsplash
   photo-1513735492246). Terra Santa: Jerusalém, Cúpula da Rocha
   (fundo-terra-santa.jpg da agência). */
const PACKAGE_IMAGES: Record<string, string> = {
  lisboa: "/images/pacotes/lisboa.jpg",
  orlando: "/images/pacotes/orlando.jpg",
  porto: "/images/pacotes/porto.jpg",
  "terra-santa": "/images/pacotes/terra-santa.jpg",
  "generic-sunset-wing": "/images/hero-jet-sunset.jpg",
};

export function getPackageImage(pkg: TravelPackage): string {
  return PACKAGE_IMAGES[pkg.image] || PACKAGE_IMAGES["generic-sunset-wing"];
}

/* F6 (revisão Léo 11/dez): pacote com a foto genérica local (jato)
   NÃO tem foto real do destino — o cartão marca "Foto ilustrativa". */
export function isPackageImageGeneric(pkg: TravelPackage): boolean {
  return pkg.image === "generic-sunset-wing";
}

/* Intenção: o botão "Quero comprar" abre o WhatsApp com a mensagem
   pré-preenchida daquele pacote — destino, datas, hotel e o total
   verificado (ou o pedido de reconfirmação, quando o preço expirou).
   Usa os helpers oficiais @/lib/contact; nada de wa.me montado à mão. */
export function buildPackageWhatsAppHref(
  pkg: TravelPackage,
  language: ContactLanguage,
  opts: { fresh: boolean; quoteId?: string },
): string {
  const topic =
    language === "en"
      ? `Package ${pkg.destination} — ${formatPackageDates(pkg, language)}`
      : language === "es"
        ? `Paquete ${pkg.destination} — ${formatPackageDates(pkg, language)}`
        : `Pacote ${pkg.destination} — ${formatPackageDates(pkg, language)}`;
  const details = opts.fresh
    ? [
        // P0-3: ID da cotação (MT-XXXXXX) como primeira linha de detalhe,
        // p/ o agente ligar a conversa ao pacote. O resto do formato,
        // que já era bom, não muda.
        ...(opts.quoteId
          ? [
              language === "en"
                ? `Quote ID: ${opts.quoteId}`
                : language === "es"
                  ? `ID de cotización: ${opts.quoteId}`
                  : `ID da cotação: ${opts.quoteId}`,
            ]
          : []),
        language === "en"
          ? `Total for 2 travelers: ${formatPackagePrice(pkg, language)} (verified on ${formatVerifiedDate(pkg, language)})`
          : language === "es"
            ? `Total para 2 personas: ${formatPackagePrice(pkg, language)} (verificado el ${formatVerifiedDate(pkg, language)})`
            : `Total para 2 pessoas: ${formatPackagePrice(pkg, language)} (verificado em ${formatVerifiedDate(pkg, language)})`,
        `${pkg.hotel.name} — ${pkg.nights} ${language === "en" ? "nights" : language === "es" ? "noches" : "noites"}`,
      ]
    : [
        ...(opts.quoteId
          ? [
              language === "en"
                ? `Quote ID: ${opts.quoteId}`
                : language === "es"
                  ? `ID de cotización: ${opts.quoteId}`
                  : `ID da cotação: ${opts.quoteId}`,
            ]
          : []),
        language === "en"
          ? `Please reconfirm the price (last verified on ${formatVerifiedDate(pkg, language)})`
          : language === "es"
            ? `Por favor, reconfirmar el precio (última verificación: ${formatVerifiedDate(pkg, language)})`
            : `Por favor, reconfirmar o preço (última verificação: ${formatVerifiedDate(pkg, language)})`,
        `${pkg.hotel.name} — ${pkg.nights} ${language === "en" ? "nights" : language === "es" ? "noches" : "noites"}`,
      ];
  return buildWhatsAppHref(buildWhatsAppMessage({ language, topic, details }));
}

/* ── Vitrine da home (lote 26/dez/2026) ─────────────────────────────
   Regras fail-closed p/ QUALQUER cartão de oferta (pacote ou deal
   do catálogo), aplicadas na camada de dados — a Home não muda:
   1) nunca misturar só-ida com ida-e-volta na mesma vitrine
      (ida-e-volta vence quando existe; só-ida só entra se for tudo);
   2) preço só com verificação fresca (MAX_FRESH_DAYS) — a data de
      verificação é a registrada (created_at/verifiedAt) e NUNCA
      avança sem uma chamada de verificação registrada: sem data
      válida e fresca, o deal sai da vitrine (a home cai p/ os
      pacotes, que já mostram "a reconfirmar" sem valor). */
export interface ShowcaseDealLike {
  return_date?: string | null;
  created_at?: string | Date | null;
  price_value?: number | null;
}

export function isVerificationFresh(
  verifiedAt: string | Date | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!verifiedAt) return false;
  const verified = verifiedAt instanceof Date ? verifiedAt : new Date(verifiedAt);
  if (Number.isNaN(verified.getTime())) return false;
  const ageDays = Math.floor(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12).getTime() -
      new Date(verified.getFullYear(), verified.getMonth(), verified.getDate(), 12).getTime()) /
      86_400_000,
  );
  return ageDays >= 0 && ageDays <= MAX_FRESH_DAYS;
}

export function selectHomogeneousFreshDeals<T extends ShowcaseDealLike>(
  deals: T[],
  now: Date = new Date(),
): T[] {
  const fresh = (deals || []).filter(
    (d) =>
      typeof d.price_value === "number" &&
      d.price_value > 0 &&
      isVerificationFresh(d.created_at, now),
  );
  const roundTrip = fresh.filter((d) => Boolean(d.return_date));
  return roundTrip.length > 0 ? roundTrip : fresh;
}
