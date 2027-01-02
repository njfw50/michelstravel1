// Rotas públicas Nuitee atrás do interruptor (P1/P3/P5/P6/P7, presidente
// 21/dez/2026 23:07). Fail-closed: gate fechado/sem chave/sem publishable
// = 503 honesto, nenhum preço inventado, provedor nunca nomeado ao cliente.
// secretKey/transactionId/prebookId: nunca logados.
// Gate jurídico único (27/dez/2026): todo prebook/book passa pelo
// enforceSellerGate (residência do perfil, fail-closed em live)
// ANTES de qualquer chamada ao provedor.
import type { Express } from "express";
import { storage } from "./storage";
import { gateForProvider } from "./services/providerRegistry";
import { getRequestUserId } from "./services/accountAccess";
import * as N from "./services/nuitee";
import { extractPrebookPayment, extractBookingRef, normalizeNuiteeExperiences } from "./services/nuiteeNormalize";
import { enforceSellerGate } from "./services/sellerGateRequest";
import { getDirectFlightSnapshot, validatePassengerAges, extractVerifiedBaseUsd, runIdempotentPrebook, prebookPayloadHash, isBookingOwner, runExclusiveBook, checkPrebookAmount } from "./services/flightCheckout";

function publishableKey(mode: string | null) {
  const v = mode === "production" ? process.env.NUITEE_PRODUCTION_PUBLISHABLE_KEY : process.env.NUITEE_SANDBOX_PUBLISHABLE_KEY;
  return v && v !== "undefined" ? v : null;
}
async function gate(res: any) {
  const g = await gateForProvider("nuitee");
  if (!g.canSell) { res.status(503).json({ error: "Indisponível no momento. Tente novamente.", code: g.reason, retryable: false }); return null; }
  // Modo teste fixo em TODA rota do provedor (busca→prebook→book):
  // site em teste nunca chama produção — sandbox não vira cobrança
  // real no meio do fluxo. O inverso (site produção, provedor teste)
  // segue alcançável p/ homologação: quem barra é só o modo da oferta.
  const settings: any = await storage.getSiteSettings().catch(() => null);
  if ((settings?.testMode ?? true) !== false && g.mode !== "test") {
    res.status(503).json({ error: "Indisponível no momento. Tente novamente.", code: "test_mode_fixed", retryable: true });
    return null;
  }
  return g;
}
function fail(res: any, r: any) { return res.status(r.retryable ? 503 : 502).json({ error: "Indisponível no momento. Tente novamente.", code: r.code, retryable: r.retryable }); }


// Formulário único (sem redundância, presidente 01/jan/2027): a tela
// pede cada dado uma vez no formato interno; a tradução p/ o contrato
// Nuitee acontece aqui no servidor. Contato nome/telefone derivam do
// passageiro 1 e do telefone único — nunca pedidos de novo.
// Contrato (docs Nuitee booking-flow-recipes): passengerType inteiro
// 0/1/2, firstName/lastName/birthday/gender M|F/nationality, documento
// plano no passageiro, contato firstName/lastName/email/
// phoneCountryCode/phoneNumber.
function splitPhone(phone: unknown): { phoneCountryCode: string; phoneNumber: string } {
  const raw = String(phone ?? "").trim();
  const digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+") && digits.length > 10) {
    // Códigos comuns da clientela; resto: 1 dígito se começar com 1.
    for (const cc of ["55", "351", "34", "44", "52", "57", "1"])
      if (digits.startsWith(cc) && digits.length - cc.length >= 7)
        return { phoneCountryCode: cc, phoneNumber: digits.slice(cc.length) };
  }
  return { phoneCountryCode: "1", phoneNumber: digits.replace(/^1(?=\d{10}$)/, "") };
}
function toNuiteePrebook(b: any) {
  const p0 = b.passengers[0] ?? {};
  const phone = splitPhone(b.contact.phone ?? p0.phoneNumber);
  return {
    contact: {
      firstName: String(p0.givenName ?? p0.firstName ?? ""),
      lastName: String(p0.familyName ?? p0.lastName ?? ""),
      email: String(b.contact.email),
      ...phone,
    },
    passengers: b.passengers.map((p: any) => {
      const out: any = {
        passengerType: p.type === "child" ? 1 : p.type === "infant_without_seat" ? 2 : 0,
        firstName: String(p.givenName ?? p.firstName ?? ""),
        lastName: String(p.familyName ?? p.lastName ?? ""),
        birthday: String(p.bornOn ?? p.dateOfBirth ?? p.birthday ?? ""),
        gender: String(p.gender ?? "").toLowerCase().startsWith("f") ? "F" : "M",
      };
      const nat = String(p.nationality ?? "").trim().toUpperCase();
      if (/^[A-Z]{2}$/.test(nat)) out.nationality = nat;
      if (p.documentNumber) {
        out.documentType = String(p.documentType ?? "passport");
        out.documentNumber = String(p.documentNumber);
        const exp = p.documentExpiryDate ?? p.documentExpiry;
        if (exp) out.documentExpiry = String(exp);
        const iss = p.documentIssuingCountry ?? p.documentIssueCountry;
        if (iss) out.documentIssueCountry = String(iss).toUpperCase();
      }
      return out;
    }),
  };
}

export function registerNuiteePublicRoutes(app: Express, purchaseGate: any, generateReferenceCode: () => string) {
  // ---- Voo: prebook/book (checkout direto, mesma tela Booking) ----
  // Oferta exata do snapshot da busca, modo fixado busca→prebook,
  // preço reconferido no verify (total do cliente é ignorado),
  // idempotência por chave, dono conferido no book. Fila única: toda
  // chamada upstream passa por services/nuitee (enqueueNuitee).
  app.post("/api/flights/direct/prebook", purchaseGate, async (req: any, res: any) => {
    const g = await gate(res); if (!g) return;
    const seller = await enforceSellerGate(req, res, { providerLive: g.chargesRealMoney }); if (!seller) return;
    const pk = publishableKey(g.mode);
    if (!pk) return res.status(503).json({ error: "Pagamento indisponível no momento.", code: "missing_publishable_key", retryable: false });
    const userId = getRequestUserId(req.user);
    if (!userId) return res.status(401).json({ error: "Entre na sua conta para continuar.", code: "login_required" });
    const b = req.body ?? {};
    if (!b.offerId || !b.contact?.email || !Array.isArray(b.passengers) || !b.passengers.length)
      return res.status(400).json({ error: "Dados incompletos.", code: "invalid_query" });
    const idemKey = String(req.headers["idempotency-key"] ?? b.idempotencyKey ?? "");
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(idemKey))
      return res.status(400).json({ error: "Pedido sem chave de idempotência. Atualize a página e tente novamente.", code: "idempotency_key_required", retryable: false });
    const snap = await getDirectFlightSnapshot(String(b.offerId));
    if (!snap) return res.status(409).json({ error: "Esta oferta expirou. Faça uma nova busca para ver preços atualizados.", code: "offer_expired", retryable: false });
    // Modo teste fixo: site em teste só prebooka em teste, e o modo da
    // busca é o modo do prebook — virar o interruptor no meio não troca
    // a oferta de ambiente em silêncio.
    const settings: any = await storage.getSiteSettings().catch(() => null);
    if ((settings?.testMode ?? true) !== false && g.mode !== "test")
      return res.status(503).json({ error: "Pagamento indisponível no momento.", code: "test_mode_fixed", retryable: false });
    if (g.mode !== snap.mode)
      return res.status(409).json({ error: "Esta oferta expirou. Faça uma nova busca para ver preços atualizados.", code: "mode_changed", retryable: false });
    const ages = validatePassengerAges(b.passengers, snap, snap.lastTravelDate);
    if (!ages.ok) return res.status(400).json({
      error: ages.code === "passenger_count_mismatch"
        ? "Os passageiros não correspondem à busca precificada. Faça uma nova busca com a composição correta."
        : "Confira a data de nascimento: bebê tem menos de 2 anos, criança de 2 a 11 e adulto 12 ou mais na data da viagem.",
      code: ages.code, retryable: false });
    const offerRef = (snap.offer as any).offerRef as string;
    const payloadHash = prebookPayloadHash({
      userId, offerRef, mode: snap.mode,
      email: String(b.contact.email).toLowerCase(),
      passengers: b.passengers.map((p: any) => [p.type, p.bornOn ?? p.dateOfBirth, p.givenName, p.familyName]),
    });
    const outcome = await runIdempotentPrebook(`${userId}:${idemKey}`, payloadHash, async () => {
      const verify = await N.nuiteeFlightVerify(offerRef);
      if (verify.status !== "ok") return { status: verify.retryable ? 503 : 502, body: { error: "Indisponível no momento. Tente novamente.", code: verify.code, retryable: verify.retryable } };
      if (verify.mode !== snap.mode) return { status: 409, body: { error: "Esta oferta expirou. Faça uma nova busca.", code: "mode_changed", retryable: false } };
      // Preço reconferido: base do verify + fórmula embutida do servidor.
      // b.totalPrice (cliente) nunca é lido. Mudou = revisão, não cobrança.
      const baseUsd = extractVerifiedBaseUsd(verify.data);
      const priced = baseUsd == null ? null : await N.nuiteeEmbeddedPrice({
        baseFareUsd: baseUsd, passengers: snap.adults + snap.children + snap.infants,
        international: snap.international,
        eurUsdRate: Number(process.env.NUITEE_EUR_USD_RATE) || undefined, vertical: "flight",
      });
      if (!priced) return { status: 502, body: { error: "Não conseguimos reconfirmar o preço desta oferta. Faça uma nova busca.", code: "price_unverified", retryable: false } };
      if (Math.abs(priced.totalUsd - snap.displayedTotalUsd) > 0.01) {
        // Atualiza o snapshot p/ o total REVISADO pelo cliente: a
        // próxima submissão confirma esse preço (verify de novo), sem loop.
        snap.displayedTotalUsd = priced.totalUsd; snap.offer.price = priced.totalUsd;
        return { status: 409, body: { error: "O preço desta oferta mudou. Revise o novo total antes de pagar.", code: "price_changed", retryable: false, updatedTotal: priced.totalUsd, currency: "USD" } };
      }
      const mapped = toNuiteePrebook(b);
      const r = await N.nuiteeFlightPrebook({ offerId: offerRef, contact: mapped.contact, passengers: mapped.passengers, usePaymentSdk: true });
      if (r.status !== "ok") return { status: r.retryable ? 503 : 502, body: { error: "Indisponível no momento. Tente novamente.", code: r.code, retryable: r.retryable } };
      const pay = extractPrebookPayment(r.data);
      if (!pay.secretKey || !pay.transactionId || !pay.prebookId)
        return { status: 502, body: { error: "Pagamento indisponível no momento.", code: "invalid_response", retryable: false } };
      const confirmedTotal = priced.totalUsd;
      // Valor do PaymentIntent conferido contra o total confirmado
      // ANTES de cobrar: divergente/ilegível = fail-closed, o
      // clientSecret não sai e nenhuma reserva é criada.
      const amountCheck = checkPrebookAmount(pay.amountUsd, pay.currency, confirmedTotal);
      if (!amountCheck.ok)
        return { status: 502, body: { error: "Não conseguimos confirmar o valor do pagamento. Faça uma nova busca.", code: amountCheck.code, retryable: false, expectedTotal: confirmedTotal, providerAmount: pay.amountUsd, providerCurrency: pay.currency } };
      const o: any = snap.offer;
      const referenceCode = generateReferenceCode();
      const booking = await storage.createBooking({
        referenceCode, userId, bookingType: "flight",
        // flightData montado do snapshot do servidor — nunca do cliente.
        flightData: {
          id: o.id, airline: o.airline, flightNumber: o.flightNumber,
          origin: o.originCode, destination: o.destinationCode,
          departureTime: o.departureTime, arrivalTime: o.arrivalTime,
          cabinClass: o.cabinClass, slices: o.slices,
          price: confirmedTotal, currency: "USD",
          checkoutMode: "direct", testMode: snap.mode === "test",
        },
        passengerDetails: b.passengers, totalPrice: confirmedTotal.toFixed(2), currency: "USD",
        status: "pending", contactEmail: String(b.contact.email), contactPhone: b.contact.phone ?? null,
        destination: o.destinationCode ?? null,
        departureDate: String(o.departureTime).slice(0, 10),
        returnDate: snap.lastTravelDate !== String(o.departureTime).slice(0, 10) ? snap.lastTravelDate : null,
        provider: "nuitee", providerPrebookId: pay.prebookId, providerTransactionId: pay.transactionId,
        ticketStatus: "pending",
      } as any);
      return { status: 200, body: { bookingId: booking.id, referenceCode, clientSecret: pay.secretKey, publishableKey: pk, checkoutMode: "direct", amount: confirmedTotal, currency: "USD", testMode: snap.mode === "test" } };
    });
    return res.status(outcome.status).json(outcome.body);
  });

  app.post("/api/flights/direct/book", purchaseGate, async (req: any, res: any) => {
    const g = await gate(res); if (!g) return;
    const seller = await enforceSellerGate(req, res, { providerLive: g.chargesRealMoney }); if (!seller) return;
    const b = req.body ?? {};
    if (!b.bookingId) return res.status(404).json({ error: "Reserva não encontrada." });
    // Trava por reserva: book concorrente (duplo clique/retry) emite
    // uma vez só; a segunda chamada relê a reserva já emitida.
    const outcome = await runExclusiveBook(String(b.bookingId), async () => {
      const booking: any = await storage.getBooking(String(b.bookingId));
      // Dono conferido: só quem fez o prebook emite; outro usuário
      // recebe "não encontrada" (existência não vaza).
      if (!booking || booking.provider !== "nuitee" || booking.bookingType !== "flight" || !isBookingOwner(booking, getRequestUserId(req.user)))
        return { status: 404, body: { error: "Reserva não encontrada." } };
      if (booking.providerBookingId) return { status: 200, body: { bookingId: booking.id, referenceCode: booking.referenceCode, status: booking.status, alreadyBooked: true, checkoutMode: "direct" } };
      const bookingTestMode = (booking.flightData as any)?.testMode;
      if (typeof bookingTestMode === "boolean" && (g.mode === "test") !== bookingTestMode)
        return { status: 409, body: { error: "Pagamento confirmado; emissão pendente. Não pague de novo — fale com a Michel's Travel.", code: "mode_changed", retryable: false } };
      const r = await N.nuiteeFlightBook({ prebookId: booking.providerPrebookId, transactionId: booking.providerTransactionId, clientReference: booking.referenceCode });
      if (r.status !== "ok") return { status: r.retryable ? 503 : 502, body: { error: "Indisponível no momento. Tente novamente.", code: r.code, retryable: r.retryable } }; // retry chama só book, nunca recobra
      const ref = extractBookingRef(r.data);
      const confirmed = /confirm|ticket|issued/i.test(ref.status ?? "");
      await storage.updateBooking(booking.id, { providerBookingId: ref.bookingId, providerBookingReference: ref.reference, status: confirmed ? "confirmed" : "pending", ticketStatus: ref.ticketNumber ? "issued" : "pending", ticketNumber: ref.ticketNumber } as any);
      return { status: 200, body: { bookingId: booking.id, referenceCode: booking.referenceCode, status: confirmed ? "confirmed" : "pending", checkoutMode: "direct" } };
    });
    return res.status(outcome.status).json(outcome.body);
  });

  // ---- Hotel: prebook/book (P5) ----
  app.post("/api/nuitee/hotels/prebook", purchaseGate, async (req: any, res: any) => {
    const g = await gate(res); if (!g) return;
    const seller = await enforceSellerGate(req, res, { providerLive: g.chargesRealMoney }); if (!seller) return;
    const pk = publishableKey(g.mode);
    if (!pk) return res.status(503).json({ error: "Pagamento indisponível no momento.", code: "missing_publishable_key", retryable: false });
    const b = req.body ?? {};
    if (!b.offerId || !b.email) return res.status(400).json({ error: "Dados incompletos.", code: "invalid_query" });
    const r = await N.nuiteeHotelPrebook(String(b.offerId));
    if (r.status !== "ok") return fail(res, r);
    const pay = extractPrebookPayment(r.data);
    if (!pay.secretKey || !pay.transactionId || !pay.prebookId) return res.status(502).json({ error: "Pagamento indisponível no momento.", code: "invalid_response" });
    const referenceCode = generateReferenceCode();
    const booking = await storage.createBooking({
      referenceCode, userId: getRequestUserId(req.user), bookingType: "hotel",
      flightData: b.hotelData ?? { provider: "nuitee", offerId: b.offerId }, passengerDetails: b.guests ?? [],
      totalPrice: String(b.totalPrice ?? "0"), currency: "USD", status: "pending",
      contactEmail: String(b.email), contactPhone: b.phone ?? null, destination: b.hotelData?.name ?? null,
      departureDate: b.checkIn ?? null, returnDate: b.checkOut ?? null,
      provider: "nuitee", providerPrebookId: pay.prebookId, providerTransactionId: pay.transactionId, ticketStatus: "pending",
    } as any);
    return res.json({ bookingId: booking.id, referenceCode, clientSecret: pay.secretKey, publishableKey: pk, prebookId: pay.prebookId, transactionId: pay.transactionId, checkoutMode: "direct" });
  });

  app.post("/api/nuitee/hotels/book", purchaseGate, async (req: any, res: any) => {
    const g = await gate(res); if (!g) return;
    const seller = await enforceSellerGate(req, res, { providerLive: g.chargesRealMoney }); if (!seller) return;
    const b = req.body ?? {};
    const booking = b.bookingId ? await storage.getBooking(String(b.bookingId)) : undefined;
    if (!booking || (booking as any).provider !== "nuitee") return res.status(404).json({ error: "Reserva não encontrada." });
    if ((booking as any).providerBookingId) return res.json({ bookingId: booking.id, referenceCode: booking.referenceCode, status: booking.status, alreadyBooked: true });
    const r = await N.nuiteeHotelBook({ prebookId: (booking as any).providerPrebookId, transactionId: (booking as any).providerTransactionId, holder: b.holder, guests: b.guests, clientReference: booking.referenceCode });
    if (r.status !== "ok") return fail(res, r);
    const ref = extractBookingRef(r.data);
    const confirmed = /confirm/i.test(ref.status ?? "");
    await storage.updateBooking(booking.id, { providerBookingId: ref.bookingId, providerBookingReference: ref.reference, status: confirmed ? "confirmed" : "pending", ticketStatus: confirmed ? "issued" : "pending" } as any);
    return res.json({ bookingId: booking.id, referenceCode: booking.referenceCode, status: confirmed ? "confirmed" : "pending", hotelConfirmationNumber: ref.reference });
  });

  // ---- Experiências (P6) ----
  app.get("/api/experiencias", async (req: any, res: any) => {
    const g = await gate(res); if (!g) return;
    const r = await N.nuiteeExperienceSearch({ query: req.query.q, city: req.query.city, countryCode: req.query.countryCode, language: req.query.language ?? "pt", currency: "USD", limit: 24 });
    if (r.status !== "ok") return fail(res, r);
    return res.json({ experiences: await normalizeNuiteeExperiences(r.data) });
  });
  app.get("/api/experiencias/:id", async (req: any, res: any) => {
    const g = await gate(res); if (!g) return;
    const r = await N.nuiteeExperienceDetail(String(req.params.id), { language: req.query.language ?? "pt", currency: "USD" });
    if (r.status !== "ok") return fail(res, r);
    const [exp] = await normalizeNuiteeExperiences([r.data]);
    return res.json({ experience: exp ?? null, detail: r.data });
  });
  app.get("/api/experiencias/:id/disponibilidade", async (req: any, res: any) => {
    const g = await gate(res); if (!g) return;
    const r = await N.nuiteeExperienceAvailability(String(req.params.id), { date: req.query.date, language: req.query.language ?? "pt" });
    if (r.status !== "ok") return fail(res, r);
    return res.json({ availability: r.data });
  });
  app.post("/api/experiencias/:id/opcoes", async (req: any, res: any) => {
    const g = await gate(res); if (!g) return;
    const r = await N.nuiteeExperienceBookingOptions(String(req.params.id), req.body ?? {});
    if (r.status !== "ok") return fail(res, r);
    return res.json({ options: r.data });
  });
  app.post("/api/experiencias/:id/prebook", purchaseGate, async (req: any, res: any) => {
    const g = await gate(res); if (!g) return;
    const seller = await enforceSellerGate(req, res, { providerLive: g.chargesRealMoney }); if (!seller) return;
    const pk = publishableKey(g.mode);
    if (!pk) return res.status(503).json({ error: "Pagamento indisponível no momento.", code: "missing_publishable_key", retryable: false });
    const b = req.body ?? {};
    if (!b.email) return res.status(400).json({ error: "Dados incompletos.", code: "invalid_query" });
    const r = await N.nuiteeExperiencePrebook(String(req.params.id), b.selection ?? {});
    if (r.status !== "ok") return fail(res, r);
    const pay = extractPrebookPayment(r.data);
    if (!pay.secretKey || !pay.transactionId || !pay.prebookId) return res.status(502).json({ error: "Pagamento indisponível no momento.", code: "invalid_response" });
    const referenceCode = generateReferenceCode();
    const booking = await storage.createBooking({
      referenceCode, userId: getRequestUserId(req.user), bookingType: "experience",
      flightData: b.experienceData ?? { provider: "nuitee", tourId: req.params.id }, passengerDetails: b.participants ?? [],
      totalPrice: String(b.totalPrice ?? "0"), currency: "USD", status: "pending", contactEmail: String(b.email),
      provider: "nuitee", providerPrebookId: pay.prebookId, providerTransactionId: pay.transactionId, ticketStatus: "pending",
    } as any);
    return res.json({ bookingId: booking.id, referenceCode, clientSecret: pay.secretKey, publishableKey: pk, prebookId: pay.prebookId, transactionId: pay.transactionId, expiresAt: pay.expiresAt, checkoutMode: "direct" });
  });
  app.post("/api/experiencias/book", purchaseGate, async (req: any, res: any) => {
    const g = await gate(res); if (!g) return;
    const seller = await enforceSellerGate(req, res, { providerLive: g.chargesRealMoney }); if (!seller) return;
    const b = req.body ?? {};
    const booking = b.bookingId ? await storage.getBooking(String(b.bookingId)) : undefined;
    if (!booking || (booking as any).provider !== "nuitee") return res.status(404).json({ error: "Reserva não encontrada." });
    if ((booking as any).providerBookingId) return res.json({ bookingId: booking.id, referenceCode: booking.referenceCode, status: booking.status, alreadyBooked: true });
    const r = await N.nuiteeExperienceBook({ prebookId: (booking as any).providerPrebookId, payment: { method: "TRANSACTION_ID", transactionId: (booking as any).providerTransactionId }, clientReference: booking.referenceCode });
    if (r.status !== "ok") return fail(res, r);
    const ref = extractBookingRef(r.data);
    const confirmed = /confirm/i.test(ref.status ?? "");
    await storage.updateBooking(booking.id, { providerBookingId: ref.bookingId, providerBookingReference: ref.reference, status: confirmed ? "confirmed" : "pending", ticketStatus: confirmed ? "issued" : "pending" } as any);
    return res.json({ bookingId: booking.id, referenceCode: booking.referenceCode, status: confirmed ? "confirmed" : "pending" });
  });

  // ---- Pós-venda: prévia exata antes de cancelar (P7) ----
  app.post("/api/bookings/:id/cancel-preview", async (req: any, res: any) => {
    const b = req.body ?? {};
    const booking: any = await storage.getBooking(String(req.params.id));
    if (!booking || booking.referenceCode !== b.referenceCode || String(booking.contactEmail).toLowerCase() !== String(b.contactEmail ?? "").toLowerCase())
      return res.status(404).json({ error: "Reserva não encontrada." });
    if (booking.provider !== "nuitee" || !booking.providerBookingId)
      return res.json({ previewAvailable: false, message: "Prévia exata indisponível para esta reserva." });
    const g = await gate(res); if (!g) return;
    const r = booking.bookingType === "experience" ? await N.nuiteeExperienceCancelPreview(booking.providerBookingId)
      : booking.bookingType === "hotel" ? await N.nuiteeHotelBooking(booking.providerBookingId)
      : await N.nuiteeFlightCancelQuote(booking.providerBookingId);
    if (r.status !== "ok") return fail(res, r);
    const d: any = r.data ?? {};
    return res.json({ previewAvailable: true, refundAmount: d.refundAmount ?? d.refund?.amount ?? null, penaltyAmount: d.penaltyAmount ?? d.cancellationFee ?? null, currency: d.currency ?? "USD", deadline: d.deadline ?? d.refundDeadline ?? null, raw: undefined });
  });
}
