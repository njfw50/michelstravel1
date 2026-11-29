/* ────────────────────────────────────────────────────────────────────
   deal-search — URL da busca ao clicar num card de oferta (DealCard).
   Rodada 10 (29/nov/2026, auditoria ChatGPT 29/nov): o preço do card
   é SÓ IDA quando não há data de volta (ofertas automáticas,
   tripType one-way no deals-automation) — o clique TEM que abrir a
   busca no mesmo tipo de viagem que o preço, senão o cliente vê outro
   preço na busca. Sem tripType na URL, a busca caía no padrão
   implícito (one-way quando sem returnDate) — funcionava por acidente;
   e uma oferta COM volta abriria busca só de ida (bug inverso). Agora
   o tipo de viagem é explícito nos dois casos (Cân. XXIII,
   fail-closed: nunca afirmar — nem navegar — o que não se sabe).
   ──────────────────────────────────────────────────────────────────── */
export interface DealSearchDeal {
  id: number;
  origin: string;
  destination: string;
  departure_date: string;
  return_date?: string;
}

export function buildDealSearchHref(deal: DealSearchDeal): string {
  const searchParams = new URLSearchParams();
  searchParams.append("origin", deal.origin);
  searchParams.append("destination", deal.destination);

  // Convert date if possible, otherwise just use today for the search to be valid
  searchParams.append("date", deal.departure_date || new Date().toISOString().split("T")[0]);
  searchParams.append("dealId", String(deal.id));

  /* O tipo de viagem é o do preço do card: sem volta = só ida;
     com volta = ida e volta com a data de volta do card. */
  if (deal.return_date) {
    searchParams.append("tripType", "round-trip");
    searchParams.append("returnDate", deal.return_date);
  } else {
    searchParams.append("tripType", "one-way");
  }
  return `/search?${searchParams.toString()}`;
}
