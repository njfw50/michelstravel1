import { searchLocalAirports } from "@/lib/airports";

/**
 * Dynamic conversational layer over the Senior form (Part D, 2026-12-09).
 *
 * Deterministic local interpreter used when the AI endpoint
 * (POST /api/senior/chat) is unavailable or does not understand — always
 * labeled as local interpretation in the UI. It only proposes; the client
 * confirms each item before anything fills the form. It never invents a
 * choice, date, price or need: every proposal carries the client's own
 * words as evidence, and a month without a day stays "dia: confirmar".
 */

export type SeniorNeedKind =
  | "wheelchair"
  | "aisle_seat"
  | "direct_flight"
  | "checked_baggage"
  | "companion"
  | "medication_timing"
  | "budget";

export interface SeniorProposal {
  id: string;
  kind: "field" | "need";
  /** form field or need kind */
  key: string;
  /** plain-words label shown to the client */
  label: string;
  /** value applied on confirmation (field proposals) */
  value?: string;
  /** the client's own words that support this proposal */
  evidence: string;
}

const NEED_PATTERNS: Array<{ kind: SeniorNeedKind; label: string; patterns: RegExp[] }> = [
  {
    kind: "wheelchair",
    label: "Precisa de cadeira de rodas / assistência no aeroporto",
    patterns: [/cadeira de rodas/i, /wheelchair/i, /silla de ruedas/i, /assist[êe]ncia no aeroporto/i, /ajuda para (andar|caminhar|se locomover)/i, /mobilidade reduzida/i],
  },
  {
    kind: "aisle_seat",
    label: "Prefere assento no corredor",
    patterns: [/corredor/i, /aisle/i, /pasillo/i],
  },
  {
    kind: "direct_flight",
    label: "Prefere voo direto, sem escala",
    patterns: [/voo direto/i, /sem escala/i, /sem parada/i, /direct flight/i, /nonstop/i, /vuelo directo/i, /sin escala/i],
  },
  {
    kind: "checked_baggage",
    label: "Vai despachar mala",
    patterns: [/mala despachada/i, /despachar (a )?mala/i, /bagagem despachada/i, /checked bag/i, /maleta facturada/i, /equipaje facturado/i],
  },
  {
    kind: "companion",
    label: "Viaja com acompanhante",
    patterns: [/acompanhante/i, /com meu (marido|filho|neto)/i, /com minha (esposa|filha|neta)/i, /companion/i, /acompañante/i],
  },
  {
    kind: "medication_timing",
    label: "Tem remédio em horário certo — confirmar horários",
    patterns: [/rem[ée]dio/i, /medica[cç][aã]o/i, /insulina/i, /medication/i, /medicamento/i],
  },
  {
    kind: "budget",
    label: "Tem um limite de orçamento",
    patterns: [/(at[ée]|no m[áa]ximo|budget|presupuesto)[^0-9]{0,20}(us\$|\$|d[óo]lares)?\s*([0-9][0-9.,]*)/i],
  },
];

const MONTHS: Record<string, number> = {
  janeiro: 1, fevereiro: 2, "março": 3, marco: 3, abril: 4, maio: 5, junho: 6,
  julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7,
  august: 8, september: 9, october: 10, november: 11, december: 12,
  enero: 1, febrero: 2, marzo: 3, mayo: 5, junio: 6, julio: 7, septiembre: 9,
  octubre: 10, noviembre: 11, diciembre: 12,
};
const MONTH_LABEL = ["", "janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function evidenceAround(text: string, match: RegExpMatchArray): string {
  const start = Math.max(0, (match.index || 0) - 24);
  const end = Math.min(text.length, (match.index || 0) + match[0].length + 24);
  return `“${text.slice(start, end).trim()}”`;
}

export function interpretSeniorText(raw: string): SeniorProposal[] {
  const text = raw.trim();
  if (!text) return [];
  const lower = text.toLowerCase();
  const proposals: SeniorProposal[] = [];
  let seq = 0;
  const add = (p: Omit<SeniorProposal, "id">) => proposals.push({ ...p, id: `p${++seq}-${p.key}` });

  // Needs — only when the client said it.
  for (const need of NEED_PATTERNS) {
    for (const pattern of need.patterns) {
      const m = text.match(pattern);
      if (m) {
        const amount = need.kind === "budget" ? m[3] : undefined;
        add({
          kind: "need",
          key: need.kind,
          label: amount ? `${need.label}: até US$ ${amount} (confirmar)` : need.label,
          value: amount,
          evidence: evidenceAround(text, m),
        });
        break;
      }
    }
  }

  // Travel month (day stays "confirmar" unless a day was said).
  for (const [name, month] of Object.entries(MONTHS)) {
    const m = lower.match(new RegExp(`(?:dia\\s+)?(\\d{1,2})?\\s*(?:de\\s+)?${name}\\b`));
    if (m) {
      const day = m[1] ? Number(m[1]) : null;
      add({
        kind: "field",
        key: "travelMonth",
        label: day
          ? `Quer viajar dia ${day} de ${MONTH_LABEL[month]} (ano: confirmar)`
          : `Quer viajar em ${MONTH_LABEL[month]} (dia e ano: confirmar)`,
        value: day ? `${month}/${day}` : `${month}`,
        evidence: evidenceAround(text, m),
      });
      break;
    }
  }

  // Passengers.
  const pax = lower.match(/(\d+|um|uma|dois|duas|tr[êe]s|quatro)\s+(pessoas|passageiros|viajantes|adultos|people|passengers|personas)/);
  if (pax) {
    const words: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, "três": 3, tres: 3, quatro: 4 };
    const n = words[pax[1]] || Number(pax[1]);
    if (n >= 1 && n <= 9) {
      add({ kind: "field", key: "passengers", label: `São ${n} viajante(s)`, value: String(n), evidence: evidenceAround(text, pax) });
    }
  }

  // Cabin class.
  const classMatch =
    lower.match(/executiva|business/) ? { v: "business", l: "Classe executiva" }
    : lower.match(/primeira classe|first class/) ? { v: "first", l: "Primeira classe" }
    : lower.match(/premium economy|econ[ôo]mica premium/) ? { v: "premium_economy", l: "Premium Economy" }
    : lower.match(/econ[ôo]mica|economy/) ? { v: "economy", l: "Classe econômica" }
    : null;
  if (classMatch) {
    add({ kind: "field", key: "cabinClass", label: classMatch.l, value: classMatch.v, evidence: evidenceAround(text, lower.match(/executiva|business|primeira classe|first class|premium economy|econ[ôo]mica premium|econ[ôo]mica|economy/)!) });
  }

  // Return intention.
  if (/ida e volta|com volta|round.?trip|ida y vuelta/.test(lower)) {
    add({ kind: "field", key: "tripType", label: "Quer ida e volta", value: "round-trip", evidence: evidenceAround(text, lower.match(/ida e volta|com volta|round.?trip|ida y vuelta/)!) });
  } else if (/s[óo] ida|apenas ida|one.?way|solo ida/.test(lower)) {
    add({ kind: "field", key: "tripType", label: "Quer só ida", value: "one-way", evidence: evidenceAround(text, lower.match(/s[óo] ida|apenas ida|one.?way|solo ida/)!) });
  }

  // Cities: "de X para Y" / "para Y" using the curated airport list.
  const cityAfter = (marker: RegExp): { label: string; iata: string; evidence: string } | null => {
    const m = text.match(marker);
    if (!m || m.index === undefined) return null;
    const rest = text.slice(m.index + m[0].length).trim();
    const words = rest.split(/\s+/).slice(0, 3).join(" ").replace(/[.,;!?]+$/, "");
    for (const candidate of [words, words.split(/\s+/).slice(0, 2).join(" "), words.split(/\s+/)[0]]) {
      const clean = candidate.replace(/[,.;!?]+$/, "");
      if (!clean || clean.length < 3) continue;
      const hits: any[] = searchLocalAirports(clean, 6);
      const exact = hits.filter((h) => (h.cityName || "").toLowerCase() === clean.toLowerCase());
      if (exact.length === 1) {
        return { label: `${exact[0].cityName} (${exact[0].iataCode})`, iata: exact[0].iataCode, evidence: evidenceAround(text, m) };
      }
      if (exact.length > 1) {
        // Ambiguous multi-airport city: propose the city, never guess the airport.
        const codes = exact.map((h) => h.iataCode).join("/");
        return { label: `${exact[0].cityName} (aeroporto: confirmar ${codes})`, iata: exact[0].cityName, evidence: evidenceAround(text, m) };
      }
      if (hits.length === 1) {
        return { label: `${hits[0].cityName || hits[0].name} (${hits[0].iataCode})`, iata: hits[0].iataCode, evidence: evidenceAround(text, m) };
      }
    }
    return null;
  };
  const origin = cityAfter(/\b(?:saindo de|de|from|desde)\s+/i);
  const destination = cityAfter(/\b(?:para|pra|to|hacia)\s+/i);
  if (origin && (!destination || origin.iata !== destination.iata)) {
    add({ kind: "field", key: "origin", label: `Vai sair de ${origin.label}`, value: origin.iata, evidence: origin.evidence });
  }
  if (destination) {
    add({ kind: "field", key: "destination", label: `Quer ir para ${destination.label}`, value: destination.iata, evidence: destination.evidence });
  }

  return proposals;
}

export function plainConfirmation(proposals: SeniorProposal[]): string {
  if (!proposals.length) return "";
  const parts = proposals.map((p) => p.label.charAt(0).toLowerCase() + p.label.slice(1));
  return `Entendi: ${parts.join("; ")}. Está certo? Confirme um por um, por favor.`;
}
