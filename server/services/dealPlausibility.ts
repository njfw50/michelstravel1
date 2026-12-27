// Plausibilidade operadora x rota (aprovado presidente 19/dez/2026, analise
// Codigo Canonico): oferta automatica da vitrine so entra se a operadora
// puder operar a rota como anunciada. Direto (stops=0) exige operadora com
// voo direto conhecido na rota; stops desconhecido ou rota fora do mapa
// = fail-closed (nao entra). Com escala, a operadora e a da conexao e o
// card mostra as escalas — plausivel. Preco abaixo do piso tambem cai.
const DIRECT_OPERATORS: Record<string, string[]> = {
  "EWR->GIG": ["united"],
  "EWR->LIS": ["tap", "united"],
  "EWR->GRU": ["united"],
  "EWR->MCO": ["united", "spirit", "frontier", "jetblue"],
  "JFK->CDG": ["air france", "delta", "american", "norse"],
};
const INTERNATIONAL = new Set(["GIG", "LIS", "GRU", "CDG"]);
export function dealPlausible(deal: { origin?: string|null; destination?: string|null; airline?: string|null; stops?: number|null; price?: number|string|null }): boolean {
  const airline = String(deal.airline || "").trim().toLowerCase();
  if (!airline || /duffel/.test(airline)) return false;
  const price = typeof deal.price === "string" ? parseFloat(deal.price) : deal.price;
  if (price != null && Number.isFinite(price)) {
    const floor = INTERNATIONAL.has(String(deal.destination || "")) ? 80 : 25;
    if (price < floor) return false;
  }
  if (deal.stops == null) return false; // escala desconhecida: fail-closed
  if (deal.stops > 0) return true;
  const allowed = DIRECT_OPERATORS[`${deal.origin}->${deal.destination}`];
  if (!allowed) return false; // direto em rota nao mapeada: fail-closed
  return allowed.some((a) => airline.includes(a));
}
