/**
 * MIA Fase 2 (2026-12-14) — camada determinística isolada.
 * Memória com consentimento, frescor Banco Vivo, elegibilidade cadastro→disparo,
 * registro de habilidades 101–200. Sem texto cliente novo (pendente Marcos),
 * sem preço inventado, sem fechar/cobrar/reservar. Fiscal continua obrigatório.
 */
export interface MiaConsentMemory {
  consent: boolean; consentAt?: string; expiresAt?: string;
  language?: "pt"|"en"|"es"; homeAirport?: string;
  preferredDestinations?: string[]; adultsDefault?: number;
  accessibility?: string[]; // ex.: wheelchair — só com consentimento
}
const SENSITIVE = /(cart[aã]o|card number|cvv|senha|password|passaporte|passport|cpf|ssn)/i;
export function miaMemorySave(m: MiaConsentMemory, patch: Partial<MiaConsentMemory>, now = new Date()): {memory: MiaConsentMemory; saved: boolean; reason?: string} {
  if (!m.consent) return { memory: m, saved: false, reason: "no_consent" };
  if (m.expiresAt && new Date(m.expiresAt) <= now) return { memory: { consent: false }, saved: false, reason: "expired" };
  const clean: Partial<MiaConsentMemory> = {};
  for (const [k,v] of Object.entries(patch)) {
    if (SENSITIVE.test(k) || (typeof v === "string" && SENSITIVE.test(v))) continue;
    // Padrão lembrado só vale válido e declarado ao cliente na hora de
    // usar (fronteira de contexto 21/dez/2026): aeroporto IATA de 3
    // letras, adultos 1–9, idioma PT/EN/ES, listas curtas de texto.
    if (k === "homeAirport" && !(typeof v === "string" && /^[A-Z]{3}$/.test(v))) continue;
    if (k === "adultsDefault" && !(typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 9)) continue;
    if (k === "language" && !(v === "pt" || v === "en" || v === "es")) continue;
    if ((k === "preferredDestinations" || k === "accessibility")
      && !(Array.isArray(v) && v.length <= 10 && v.every((x) => typeof x === "string" && x.length <= 60 && !SENSITIVE.test(x)))) continue;
    if (!["language", "homeAirport", "preferredDestinations", "adultsDefault", "accessibility", "expiresAt"].includes(k)) continue;
    (clean as any)[k] = v;
  }
  return { memory: { ...m, ...clean, consent: true }, saved: true };
}
export function miaMemoryForget(_m: MiaConsentMemory): MiaConsentMemory { return { consent: false }; }
export function miaMemoryUsable(m: MiaConsentMemory, now = new Date()): boolean {
  return !!m.consent && (!m.expiresAt || new Date(m.expiresAt) > now);
}
export interface BancoVivoEntry { destination: string; priceUsd?: number; verifiedAt?: string; internalLink?: string; }
export function miaBancoVivoFresh(e: BancoVivoEntry, now = new Date(), maxHours = 36): boolean {
  if (!e.priceUsd || !e.verifiedAt || !e.internalLink?.startsWith("/")) return false;
  const age = now.getTime() - new Date(e.verifiedAt).getTime();
  return age >= 0 && age <= maxHours * 3600_000;
}
export interface Subscriber { email?: string; phone?: string; destination: string; consent: boolean; unsubscribed?: boolean; }
export function miaDispatchEligible(s: Subscriber, e: BancoVivoEntry, sentKeys: Set<string>, now = new Date()): {eligible: boolean; reason?: string; key?: string} {
  if (!s.consent || s.unsubscribed) return { eligible: false, reason: "no_consent" };
  if (!s.email && !s.phone) return { eligible: false, reason: "no_channel" };
  if (s.destination.toLowerCase() !== e.destination.toLowerCase()) return { eligible: false, reason: "destination_mismatch" };
  if (!miaBancoVivoFresh(e, now)) return { eligible: false, reason: "price_not_verified" };
  const key = `${(s.email||s.phone)}|${e.destination}|${e.verifiedAt}`;
  if (sentKeys.has(key)) return { eligible: false, reason: "duplicate", key };
  return { eligible: true, key };
}
/** Habilidades 101–200: catálogo com estado honesto. */
export type AbilityStatus = "implemented_isolated"|"pending_marcos_text"|"pending_provider"|"pending_president";
export interface MiaAbility { id: number; area: string; name: string; status: AbilityStatus; }
const AREAS: [string, string[], AbilityStatus][] = [
  ["memoria-consentimento", ["opt-in","opt-out/forget","expiry","no-sensitive","language","home-airport","destinations","adults-default","accessibility","audit-log"], "implemented_isolated"],
  ["banco-vivo-automatico", ["freshness-36h","internal-link-only","dated-price","stale-no-number","destination-match","dedupe","reverify-queue","supplier-hidden","fee-table","log"], "implemented_isolated"],
  ["cadastro-disparo", ["consent","unsubscribe","channel-check","destination-match","fresh-price-gate","dedupe-key","queue-no-provider","send-log-no-pii","email-provider","whatsapp-provider"], "pending_provider"],
  ["homologacao-expandida", ["real-case-verbatim","messy-pt","messy-en","messy-es","multi-leg-3","correction-mid","security","price-grounding","fiscal-block","matrix-2000"], "implemented_isolated"],
  ["senior-avancado", ["interior-city","wheelchair","name-spelling","separate-ticket-warn","supervision","repeat","simplify","voice-slow","companion","checklist"], "pending_marcos_text"],
  ["vendas-consultivas", ["tiers","direct-plus-connection","per-pax-total","carry-vs-checked","objection-price","followup-5","lead-qualify","internal-links","no-discount","close-president"], "pending_marcos_text"],
  ["produtos", ["cruise-package-2plus1","universal","hotels-stays","packages","rail","tours-viator-internal","senior","destinos","pacotes","search"], "pending_president"],
  ["governanca", ["fiscal-11","no-invented-price","no-close-charge","white-label","marcos-marina-leo","president-gate","incident-regression","log-audit","provider-fallback","kill-switch"], "implemented_isolated"],
  ["idiomas", ["pt","en","es","detect","correction-lang","numbers","dates","airports-metro","named-airport","ambiguous-ask"], "implemented_isolated"],
  ["operacao", ["queue-escalation","lead-handoff","watermark","dedupe-lead","do-not-disturb","suppression","rate-care","fail-closed","preview-gate","rollback"], "pending_president"],
];
export const MIA_ABILITIES_101_200: MiaAbility[] = AREAS.flatMap(([area, names, status], ai) =>
  names.map((name, i) => ({ id: 101 + ai * 10 + i, area, name, status })));

/** Status público Fase 2 (preview): habilidades + frescor Banco Vivo real da KB. */
export function miaFase2Status(kbEntries: Array<{category:string;question:string;answer:string;tags:string}>, now = new Date()) {
  const areas = [...new Set(MIA_ABILITIES_101_200.map(a=>a.area))].map(area=>{
    const items=MIA_ABILITIES_101_200.filter(a=>a.area===area);
    return { area, status: items[0].status, count: items.length, range: `${items[0].id}–${items[items.length-1].id}` };
  });
  const months:Record<string,number>={jan:0,fev:1,mar:2,abr:3,mai:4,jun:5,jul:6,ago:7,set:8,out:9,nov:10,dez:11};
  const bancoVivo = kbEntries.filter(e=>e.tags.includes("banco-vivo")&&!e.question.startsWith("BANCO_")).map(e=>{
    const dm=e.answer.match(/verificad[ao][^0-9]*(\d{1,2})\/(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\/(\d{4})/i);
    const verifiedAt = dm? new Date(Date.UTC(+dm[3],months[dm[2].toLowerCase()],+dm[1],12)).toISOString():undefined;
    const link=e.answer.match(/michelstravel\.com(\/[a-z-]+)/)?.[1];
    const price=Number(e.answer.match(/US\$\s*([\d.,]+)/)?.[1]?.replace(/,/g,""))||undefined;
    const entry={destination:e.question.split("—")[1]?.trim().split(",")[0]||e.category,priceUsd:price,verifiedAt,internalLink:link};
    const fresh=miaBancoVivoFresh(entry,now);
    // Preço velho = nenhum número sai (regra Fase 2).
    return { category:e.category, title:e.question, verifiedAt: verifiedAt??null, internalLink:link??null, fresh, priceUsd: fresh?price:null, state: fresh?"fresh":"price_not_verified" };
  });
  return { fase:2, preview:false, textsPendingMarcos:true, abilities:{total:MIA_ABILITIES_101_200.length,areas}, bancoVivo:{total:bancoVivo.length,fresh:bancoVivo.filter(b=>b.fresh).length,stale:bancoVivo.filter(b=>!b.fresh).length,entries:bancoVivo}, dispatch:{provider:"pending_provider"}, memory:{consentRequired:true,sensitiveNeverSaved:true} };
}
