/* Manifesto de preço da vitrine (Código Canônico, lote 22/dez/2026 —
   ordem do presidente: "Conserta tudo pra o Código Canônico nao ser
   violado"). Todo preço exibido (pacote, ingresso Universal, oferta)
   carrega manifesto por item: fonte + data/hora de verificação +
   hash que amarra sujeito+preço+moeda+fonte+verificação. Sem
   manifesto válido e fresco (≤36h), fail-closed: o preço não entra
   e o cartão mostra "a reconfirmar". Trocar preço/fonte/data sem
   regenerar o manifesto quebra o hash e derruba o preço — nenhuma
   troca silenciosa sem registro auditável (o manifesto versionado
   no JSON/seed, ou o manifest_hash gravado no banco). */
export interface PriceManifest {
  source: string;
  verified_at: string;
  subject: string;
  hash: string;
}

export interface PriceManifestInput {
  subject: string;
  price?: number | null;
  currency?: string | null;
  source?: string | null;
  verifiedAt?: string | Date | null;
}

export const PRICE_MANIFEST_MAX_FRESH_MS = 36 * 60 * 60 * 1000;

/* FNV-1a 32-bit — trava de integridade do manifesto, não segredo.
   Espelho em script/universal-tickets-update.mjs (mesma função);
   a regressão confere os dois lados com o mesmo vetor. */
export function priceManifestHash(parts: string[]): string {
  let h = 0x811c9dc5;
  const s = parts.join("|");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

function manifestParts(input: Required<Pick<PriceManifestInput, "subject">> & {
  price: number;
  currency: string;
  source: string;
  verifiedIso: string;
}): string[] {
  return [
    input.subject,
    input.price.toFixed(2),
    input.currency,
    input.source,
    input.verifiedIso,
  ];
}

/** Fonte honesta: presente e sem "a reconfirmar" disfarçado de fonte. */
export function isHonestPriceSource(source: string | null | undefined): boolean {
  const s = (source || "").trim();
  return !!s && !/reconfirm/i.test(s);
}

/** Constrói o manifesto só com base completa e fresca; senão null. */
export function buildPriceManifest(
  input: PriceManifestInput,
  now: Date = new Date(),
): PriceManifest | null {
  const subject = (input.subject || "").trim();
  const source = (input.source || "").trim();
  const price = typeof input.price === "number" ? input.price : NaN;
  const verified = input.verifiedAt ? new Date(input.verifiedAt) : new Date(NaN);
  const ageMs = now.getTime() - verified.getTime();
  if (
    !subject ||
    !isHonestPriceSource(source) ||
    !Number.isFinite(price) ||
    price <= 0 ||
    !Number.isFinite(ageMs) ||
    ageMs < 0 ||
    ageMs > PRICE_MANIFEST_MAX_FRESH_MS
  ) {
    return null;
  }
  const verifiedIso = verified.toISOString();
  return {
    source,
    verified_at: verifiedIso,
    subject,
    hash: priceManifestHash(
      manifestParts({
        subject,
        price,
        currency: input.currency || "USD",
        source,
        verifiedIso,
      }),
    ),
  };
}

/** Gate: o manifesto gravado confere com o item e segue fresco? */
export function isPriceManifestValid(
  manifest: PriceManifest | null | undefined,
  input: PriceManifestInput,
  now: Date = new Date(),
): boolean {
  if (!manifest) return false;
  const rebuilt = buildPriceManifest(
    { ...input, source: manifest.source, verifiedAt: manifest.verified_at },
    now,
  );
  return (
    !!rebuilt &&
    rebuilt.hash === manifest.hash &&
    rebuilt.subject === manifest.subject &&
    rebuilt.subject === (input.subject || "").trim()
  );
}

/** Sujeito canônico do pacote: id + destino + datas da viagem. */
export function packageManifestSubject(pkg: {
  id: string;
  destinationCode: string;
  dates: { start: string; end: string };
}): string {
  return `package:${pkg.id}:${pkg.destinationCode}:${pkg.dates.start}:${pkg.dates.end}`;
}

/** Sujeito canônico do ingresso Universal: id + data de início. */
export function universalManifestSubject(ticket: {
  id: string;
  startDate: string;
}): string {
  return `universal:${ticket.id}:${ticket.startDate}`;
}

/** Sujeito canônico do hotel verificado: id + entrada/saída. */
export function hotelManifestSubject(hotel: {
  id: string;
  checkIn: string;
  checkOut: string;
}): string {
  return `hotel:${hotel.id}:${hotel.checkIn}:${hotel.checkOut}`;
}
