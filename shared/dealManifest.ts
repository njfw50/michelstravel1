/* Manifesto de preço da vitrine (vigia 21/dez/2026 10:03 EST):
   oferta da home só exibe preço com base provada — rota, data de
   partida, fonte e verificação fresca (≤36h). Sem base, fail-closed:
   a oferta não entra com número (valor redondo sem lastro nunca).
   O hash amarra rota+datas+preço+fonte+verificação: mudou qualquer
   campo, o manifesto não confere e o preço cai. */
export interface DealBasisInput {
  origin?: string | null;
  destination?: string | null;
  departureDate?: string | null;
  returnDate?: string | null;
  price?: number | null;
  currency?: string | null;
  source?: string | null;
  verifiedAt?: string | Date | null;
}

export interface DealFareBasis {
  source: string;
  verified_at: string;
  route: string;
  departure_date: string;
  return_date: string | null;
  hash: string;
}

export const DEAL_MAX_FRESH_MS = 36 * 60 * 60 * 1000;

function basisHash(parts: string[]): string {
  // FNV-1a 32-bit — trava de integridade do manifesto, não segredo.
  let h = 0x811c9dc5;
  const s = parts.join("|");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export function buildDealFareBasis(
  input: DealBasisInput,
  now: Date = new Date(),
): DealFareBasis | null {
  const origin = (input.origin || "").trim().toUpperCase();
  const destination = (input.destination || "").trim().toUpperCase();
  const departure = (input.departureDate || "").slice(0, 10);
  const source = (input.source || "").trim();
  const price = typeof input.price === "number" ? input.price : NaN;
  const verified = input.verifiedAt ? new Date(input.verifiedAt) : new Date(NaN);
  const ageMs = now.getTime() - verified.getTime();
  if (
    !/^[A-Z]{3}$/.test(origin) ||
    !/^[A-Z]{3}$/.test(destination) ||
    origin === destination ||
    !/^\d{4}-\d{2}-\d{2}$/.test(departure) ||
    !source ||
    !Number.isFinite(price) ||
    price <= 0 ||
    !Number.isFinite(ageMs) ||
    ageMs < 0 ||
    ageMs > DEAL_MAX_FRESH_MS
  ) {
    return null;
  }
  const returnDate = input.returnDate ? input.returnDate.slice(0, 10) : null;
  const verifiedIso = verified.toISOString();
  return {
    source,
    verified_at: verifiedIso,
    route: `${origin}->${destination}`,
    departure_date: departure,
    return_date: returnDate,
    hash: basisHash([
      origin,
      destination,
      departure,
      returnDate || "",
      price.toFixed(2),
      input.currency || "USD",
      source,
      verifiedIso,
    ]),
  };
}

/** Cliente confere o manifesto recebido antes de exibir o preço. */
export function isDealFareBasisValid(
  basis: DealFareBasis | null | undefined,
  input: DealBasisInput,
  now: Date = new Date(),
): boolean {
  if (!basis) return false;
  const rebuilt = buildDealFareBasis(
    { ...input, source: basis.source, verifiedAt: basis.verified_at },
    now,
  );
  return !!rebuilt && rebuilt.hash === basis.hash && rebuilt.route === basis.route;
}
