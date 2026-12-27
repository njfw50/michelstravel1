/* Duffel Stays — TEST MODE ONLY (preview go-live review flow).
   Fail-closed: only a duffel_test_ token is ever used here; a live
   token is refused, so this code can never create a live booking or
   charge real money. Token stays server-side, never in the browser. */
const BASE = "https://api.duffel.com";

export function staysTestToken(): string | null {
  const t = process.env.DUFFEL_API_TOKEN || "";
  return t.startsWith("duffel_test_") ? t : null;
}

async function call(path: string, body?: unknown) {
  const token = staysTestToken();
  if (!token) {
    const e: any = new Error("Duffel Stays test token not configured in this environment");
    e.code = "STAYS_TEST_TOKEN_MISSING";
    throw e;
  }
  const res = await fetch(`${BASE}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Duffel-Version": "v2",
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify({ data: body }),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e: any = new Error(json?.errors?.[0]?.message || `Duffel Stays ${res.status}`);
    e.code = json?.errors?.[0]?.code || "DUFFEL_STAYS_ERROR";
    e.status = res.status;
    throw e;
  }
  return json.data;
}

const money = (r: any) =>
  r ? { amount: r.total_amount ?? r.amount ?? null, currency: r.total_currency ?? r.currency ?? null } : null;

export function normalizeResult(r: any) {
  const a = r.accommodation ?? {};
  // Auditoria 15/dez/2026 (cheapestRate null em 328/328): a busca nem
  // sempre traz cheapest_rate nem rooms/rates — rates completas vêm do
  // fetch_all_rates. Quando a resposta JÁ traz rates (em qualquer
  // quarto), o cheapest é derivado do menor total; sem rates na
  // resposta, continua null honesto (nunca preço inventado).
  const allRates: any[] = [
    ...(Array.isArray(r.rates) ? r.rates : []),
    ...(a.rooms ?? []).flatMap((room: any) => room.rates ?? []),
  ].filter((rate: any) => rate && (rate.total_amount ?? rate.amount) != null);
  const derived = allRates.length
    ? allRates.reduce((min: any, rate: any) =>
        Number(rate.total_amount ?? rate.amount) < Number(min.total_amount ?? min.amount) ? rate : min)
    : null;
  const cheapest = r.cheapest_rate ?? derived
    ?? (r.cheapest_rate_total_amount != null
      ? { id: null, total_amount: r.cheapest_rate_total_amount, total_currency: r.cheapest_rate_currency ?? null }
      : null);
  return {
    searchResultId: r.id,
    accommodationId: a.id ?? null,
    name: a.name ?? "confirmar",
    stars: a.rating ?? null,
    reviewScore: a.review_score ?? null,
    reviewCount: a.review_count ?? null,
    photo: a.photos?.[0]?.url ?? null,
    photos: (a.photos ?? []).slice(0, 6).map((p: any) => p.url).filter(Boolean),
    address: a.location?.address
      ? [a.location.address.line_one, a.location.address.city_name, a.location.address.country_code].filter(Boolean).join(", ")
      : null,
    amenities: (a.amenities ?? []).map((x: any) => x.type ?? x).filter(Boolean),
    checkInTime: a.check_in_information?.check_in_after_time ?? null,
    checkOutTime: a.check_in_information?.check_out_before_time ?? null,
    cheapestRate: cheapest
      ? {
          rateId: cheapest.id ?? null,
          total: money(cheapest),
          boardType: cheapest.board_type ?? null,
          paymentType: cheapest.payment_type ?? null,
          freeCancellation: cheapest.cancellation_timeline?.length
            ? cheapest.cancellation_timeline.some((c: any) => Number(c.refund_amount) > 0)
            : null,
        }
      : null,
  };
}

export async function staysSearch(input: {
  checkIn: string; checkOut: string; rooms: number; adults: number;
  latitude: number; longitude: number; radiusKm: number;
}) {
  const data = await call("/stays/search", {
    rooms: input.rooms,
    check_in_date: input.checkIn,
    check_out_date: input.checkOut,
    guests: Array.from({ length: input.adults }, () => ({ type: "adult" })),
    location: {
      radius: input.radiusKm,
      geographic_coordinates: { latitude: input.latitude, longitude: input.longitude },
    },
  });
  const results = Array.isArray(data) ? data : data?.results ?? [];
  return { mode: "test" as const, results: results.map(normalizeResult) };
}

export async function staysRates(searchResultId: string) {
  const data = await call(`/stays/search_results/${encodeURIComponent(searchResultId)}/actions/fetch_all_rates`, {});
  const a = data?.accommodation ?? data ?? {};
  const rooms = (a.rooms ?? []).map((room: any) => ({
    name: room.name ?? "confirmar",
    beds: (room.beds ?? []).map((b: any) => `${b.count ?? 1}× ${b.type ?? "cama"}`).join(", ") || null,
    rates: (room.rates ?? []).map((rate: any) => ({
      rateId: rate.id,
      total: money(rate),
      boardType: rate.board_type ?? null,
      paymentType: rate.payment_type ?? null,
      cancellation: rate.cancellation_timeline ?? null,
      conditions: rate.conditions ?? [],
    })),
  }));
  return { mode: "test" as const, hotel: normalizeResult({ id: searchResultId, accommodation: a }), rooms };
}

export async function staysQuote(rateId: string) {
  const q = await call("/stays/quotes", { rate_id: rateId });
  return {
    mode: "test" as const,
    quoteId: q.id,
    total: money(q),
    checkIn: q.check_in_date ?? null,
    checkOut: q.check_out_date ?? null,
    expiresAt: q.expires_at ?? null,
    accommodationName: q.accommodation?.name ?? null,
  };
}

export async function staysBook(input: {
  quoteId: string; email: string; phone: string;
  guests: Array<{ givenName: string; familyName: string; bornOn: string }>;
  specialRequests?: string;
}) {
  const b = await call("/stays/bookings", {
    quote_id: input.quoteId,
    email: input.email,
    phone_number: input.phone,
    guests: input.guests.map((g) => ({ given_name: g.givenName, family_name: g.familyName, born_on: g.bornOn })),
    ...(input.specialRequests ? { accommodation_special_requests: input.specialRequests } : {}),
  });
  return {
    mode: "test" as const,
    bookingId: b.id,
    reference: b.reference ?? null,
    status: b.status ?? null,
    checkIn: b.check_in_date ?? null,
    checkOut: b.check_out_date ?? null,
    total: money(b),
    accommodationName: b.accommodation?.name ?? null,
    keyCollection: b.key_collection ?? null,
  };
}
