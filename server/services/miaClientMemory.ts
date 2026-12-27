/**
 * Memória do cliente que a MIA lê e exibe — ordem do presidente
 * 21/dez/2026 09:11 EST: "A memória existe. A MIA só tem que ter a
 * capacidade de buscá-la, lê-la e exibir na tela."
 *
 * A memória JÁ vive no perfil (customer_profiles: destinos preferidos,
 * travel_preferences, aeroporto/idioma, bagagem, viajantes salvos,
 * fidelidade, alertas de preço). Aqui não se cria memória nova nem se
 * duplica estrutura: só se monta a visão segura que a MIA busca, lê,
 * exibe na tela e usa na conversa.
 *
 * Nunca sai daqui: documento, número de fidelidade, cartão (nem
 * mascarado), endereço, nascimento, contato de emergência, senha.
 * Só cliente logado — anônimo não tem memória lida nem exibida.
 */
export interface MiaClientMemory {
  hasMemory: boolean;
  firstName: string | null;
  language: string | null;
  homeAirport: string | null;
  preferredDestinations: string[];
  seat: string | null;
  meal: string | null;
  cabin: string | null;
  currency: string | null;
  seniorMode: boolean;
  bagsPreference: string | null;
  connectionTolerance: string | null;
  accessibility: string | null;
  travelers: string[];
  loyaltyPrograms: string[];
  priceAlerts: Array<{ origin: string; destination: string; maxPrice: number | null }>;
}

const str = (v: unknown, max = 120): string =>
  typeof v === "string" ? v.trim().slice(0, max) : "";
const strList = (v: unknown, maxItems = 12): string[] =>
  Array.isArray(v) ? v.map((x) => str(x, 60)).filter(Boolean).slice(0, maxItems) : [];
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const arr = (v: unknown): Array<Record<string, unknown>> =>
  Array.isArray(v) ? v.filter((x) => x && typeof x === "object").map((x) => x as Record<string, unknown>) : [];

/** Monta a memória exibível a partir da linha do perfil existente. */
export function buildMiaClientMemory(
  profile: Record<string, unknown> | null | undefined,
  displayName?: string | null,
): MiaClientMemory {
  const p = obj(profile);
  const prefs = obj(p.travelPreferences);
  const seat = str(prefs.seat, 30);
  const meal = str(prefs.meal, 30);
  const currency = str(prefs.currency, 10);
  const bags = str(p.bagsPreference, 30);
  const connection = str(p.connectionTolerance, 30);
  const memory: MiaClientMemory = {
    hasMemory: false,
    firstName: str(displayName, 60).split(" ")[0] || null,
    // Idioma/aeroporto: coluna do perfil primeiro, preferência depois.
    language: str(p.preferredLanguage, 10) || str(prefs.language, 10) || null,
    homeAirport: str(p.preferredAirport, 40) || str(prefs.homeAirport, 40) || null,
    preferredDestinations: strList(p.preferredDestinations),
    // Default não é memória: só entra o que o cliente realmente escolheu.
    seat: seat && seat !== "no_preference" ? seat : null,
    meal: meal && meal !== "no_preference" && meal !== "standard" ? meal : null,
    cabin: str(prefs.cabin, 30) || null,
    currency: currency && currency !== "USD" ? currency : null,
    seniorMode: prefs.seniorMode === true || p.seniorAssistantEnabled === true || p.experienceMode === "senior",
    bagsPreference: bags && bags !== "flexible" ? bags : null,
    connectionTolerance: connection && connection !== "balanced" ? connection : null,
    accessibility: str(p.accessibilityNeeds, 200) || str(prefs.accessibility, 200) || null,
    // Viajantes salvos: só o nome — documento/nascimento nunca.
    travelers: arr(p.savedPassengers)
      .map((t) => [str(t.firstName, 60), str(t.lastName, 60)].filter(Boolean).join(" "))
      .filter(Boolean)
      .slice(0, 12),
    // Fidelidade: só o nome do programa — número de membro nunca.
    loyaltyPrograms: arr(p.loyaltyPrograms).map((l) => str(l.program, 60)).filter(Boolean).slice(0, 12),
    priceAlerts: arr(p.priceAlerts)
      .filter((a) => a.active !== false && str(a.origin, 40) && str(a.destination, 40))
      .map((a) => ({
        origin: str(a.origin, 40),
        destination: str(a.destination, 40),
        maxPrice: Number.isFinite(Number(a.maxPrice)) && Number(a.maxPrice) > 0 ? Math.round(Number(a.maxPrice)) : null,
      }))
      .slice(0, 12),
  };
  memory.hasMemory = Boolean(
    memory.homeAirport || memory.preferredDestinations.length || memory.seat || memory.meal ||
    memory.cabin || memory.currency || memory.seniorMode || memory.bagsPreference ||
    memory.connectionTolerance || memory.accessibility || memory.travelers.length ||
    memory.loyaltyPrograms.length || memory.priceAlerts.length,
  );
  return memory;
}

/**
 * Contexto pra conversa: a MIA usa a memória pra personalizar, sem
 * inventar fato além do perfil e confirmando antes de assumir.
 * Sem memória (ou anônimo), retorna null — nada é injetado.
 */
export function miaMemoryContext(memory: MiaClientMemory): string | null {
  if (!memory.hasMemory) return null;
  const facts: string[] = [];
  if (memory.firstName) facts.push(`nome: ${memory.firstName}`);
  if (memory.language) facts.push(`idioma preferido: ${memory.language}`);
  if (memory.homeAirport) facts.push(`aeroporto de casa: ${memory.homeAirport}`);
  if (memory.preferredDestinations.length) facts.push(`destinos preferidos: ${memory.preferredDestinations.join(", ")}`);
  if (memory.cabin) facts.push(`cabine: ${memory.cabin}`);
  if (memory.seat) facts.push(`assento: ${memory.seat}`);
  if (memory.meal) facts.push(`refeição: ${memory.meal}`);
  if (memory.bagsPreference) facts.push(`bagagem: ${memory.bagsPreference}`);
  if (memory.connectionTolerance) facts.push(`conexões: ${memory.connectionTolerance}`);
  if (memory.currency) facts.push(`moeda: ${memory.currency}`);
  if (memory.seniorMode) facts.push("modo sênior ativo");
  if (memory.accessibility) facts.push(`acessibilidade: ${memory.accessibility}`);
  if (memory.travelers.length) facts.push(`viajantes salvos: ${memory.travelers.join(", ")}`);
  if (memory.loyaltyPrograms.length) facts.push(`programas de fidelidade: ${memory.loyaltyPrograms.join(", ")}`);
  if (memory.priceAlerts.length) {
    facts.push(`alertas de preço: ${memory.priceAlerts.map((a) => `${a.origin}→${a.destination}${a.maxPrice ? ` até US$${a.maxPrice}` : ""}`).join("; ")}`);
  }
  if (!facts.length) return null;
  return (
    "Memória do cliente logado (perfil dele na Michel's Travel — a MIA lê e exibe esta memória na tela): " +
    facts.join("; ") +
    ". Use pra personalizar (ex.: partir do aeroporto de casa e dos destinos preferidos), confirmando com o cliente antes de assumir qualquer item na busca. Nunca invente fato além desta memória, nunca mencione documento, cartão ou dado sensível."
  );
}
