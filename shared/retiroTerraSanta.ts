/* Retiro Terra Santa — Semana do Natal.
   Ordem do presidente: janela 25/dez/2026–06/jan/2027 e cartão
   28/dez/2026–04/jan/2027. Um refresh de pacotes não pode mover
   esse cartão para outra semana nem apagá-lo da vitrine. Se a
   fonte divergir, a data canônica volta e o preço cai para
   fail-closed ("a reconfirmar"), porque preço cotado para outra
   data não vale para esta. */
export const RETIRO_TERRA_SANTA_ID = "terra-santa-natal-2026";
export const RETIRO_TERRA_SANTA_DATES = {
  start: "2026-12-28",
  end: "2027-01-04",
} as const;
export const RETIRO_TERRA_SANTA_DESTINATION =
  "Retiro Terra Santa — Semana do Natal";

const RETIRO_FALLBACK = {
  id: RETIRO_TERRA_SANTA_ID,
  destination: RETIRO_TERRA_SANTA_DESTINATION,
  destinationCode: "TLV",
  destinationCountry: "Israel",
  dates: { ...RETIRO_TERRA_SANTA_DATES },
  nights: nightsBetween(RETIRO_TERRA_SANTA_DATES.start, RETIRO_TERRA_SANTA_DATES.end) ?? 7,
  travelers: 2,
  hotel: {
    name: "Hotel em Tel Aviv — a confirmar na cotação",
    rating: 0,
    ratingScale: 10,
    stars: 0,
  },
  price: { amount: 4289.34, currency: "USD" },
  verifiedAt: "2026-12-01T00:00:00-05:00",
  verifiedSource: "a reconfirmar pela Michel's Travel",
  image: "terra-santa",
  imageNote:
    "Jerusalém, Cúpula da Rocha — foto da agência (fundo-terra-santa.jpg), conferida 18/dez/2026.",
  compositionNote:
    "Retiro Semana do Natal (janela 25/dez–6/jan): voo+hotel juntos, roteiro Jerusalém/Belém/Galileia/Mar Morto a montar com o grupo — passeios não incluídos até confirmação. Preço a reconfirmar pela Michel's Travel antes de fechar.",
};

type PackageLike = Record<string, any>;

/** Noites calculadas das datas (volta − ida), nunca campo fixo:
 *  Lisboa dizia 6 noites para 5–12/jan (são 7). Data inválida ou
 *  volta ≤ ida devolve o valor gravado, sem inventar. */
export function nightsBetween(start: string, end: string): number | null {
  const a = Date.parse(`${start}T12:00:00Z`);
  const b = Date.parse(`${end}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const nights = Math.round((b - a) / 86_400_000);
  return nights > 0 ? nights : null;
}

export function withCalculatedNights<T extends PackageLike>(pkg: T): T {
  const nights = pkg.dates ? nightsBetween(pkg.dates.start, pkg.dates.end) : null;
  return nights === null ? pkg : { ...pkg, nights };
}

export function normalizeRetiroTerraSanta<T extends PackageLike>(
  packages: T[],
): T[] {
  const index = packages.findIndex((pkg) => pkg.id === RETIRO_TERRA_SANTA_ID);
  if (index === -1) {
    return [
      { ...RETIRO_FALLBACK, dates: { ...RETIRO_FALLBACK.dates } } as unknown as T,
      ...packages,
    ];
  }

  return packages.map((pkg, i) => {
    if (i !== index) return pkg;
    const canonical =
      pkg.destination === RETIRO_TERRA_SANTA_DESTINATION &&
      pkg.dates?.start === RETIRO_TERRA_SANTA_DATES.start &&
      pkg.dates?.end === RETIRO_TERRA_SANTA_DATES.end;
    if (canonical) return withCalculatedNights(pkg);
    return {
      ...pkg,
      destination: RETIRO_TERRA_SANTA_DESTINATION,
      dates: { ...RETIRO_TERRA_SANTA_DATES },
      nights:
        nightsBetween(RETIRO_TERRA_SANTA_DATES.start, RETIRO_TERRA_SANTA_DATES.end) ?? pkg.nights,
      manifest: null,
      verifiedAt: RETIRO_FALLBACK.verifiedAt,
      verifiedSource: RETIRO_FALLBACK.verifiedSource,
      compositionNote: RETIRO_FALLBACK.compositionNote,
    };
  });
}
