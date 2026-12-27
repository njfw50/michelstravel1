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

function publishableKey(mode: string | null) {
  const v = mode === "production" ? process.env.NUITEE_PRODUCTION_PUBLISHABLE_KEY : process.env.NUITEE_SANDBOX_PUBLISHABLE_KEY;
  return v && v !== "undefined" ? v : null;
}
async function gate(res: any) {
  const g = await gateForProvider("nuitee");
  if (!g.canSell) { res.status(503).json({ error: "Indisponível no momento. Tente novamente.", code: g.reason, retryable: false }); return null; }
  return g;
}
function fail(res: any, r: any) { return res.status(r.retryable ? 503 : 502).json({ error: "Indisponível no momento. Tente novamente.", code: r.code, retryable: r.retryable }); }

export function registerNuiteePublicRoutes(app: Express, purchaseGate: any, generateReferenceCode: () => string) {
  // ---- Voo: prebook/book (P3, mesma tela Booking) ----
  app.post("/api/nuitee/flights/prebook", purchaseGate, async (req: any, res: any) => {
    const g = await gate(res); if (!g) return;
    const seller = await enforceSellerGate(req, res, { providerLive: g.chargesRealMoney }); if (!seller) return;
    const pk = publishableKey(g.mode);
    if (!pk) return res.status(503).json({ error: "Pagamento indisponível no momento.", code: "missing_publishable_key", retryable: false });
    const b = req.body ?? {};
    if (!b.offerId || !b.contact?.email || !Array.isArray(b.passengers) || !b.passengers.length)
      return res.status(400).json({ error: "Dados incompletos.", code: "invalid_query" });
    const verify = await N.nuiteeFlightVerify(String(b.offerId));
    if (verify.status !== "ok") return fail(res, verify);
    const r = await N.nuiteeFlightPrebook({ offerId: String(b.offerId), contact: b.contact, passengers: b.passengers, usePaymentSdk: true });
    if (r.status !== "ok") return fail(res, r);
    const pay = extractPrebookPayment(r.data);
    if (!pay.secretKey || !pay.transactionId || !pay.prebookId)
      return res.status(502).json({ error: "Pagamento indisponível no momento.", code: "invalid_response" });
    // Guarda irrecuperáveis na reserva local pendente ANTES de confirmar.
    const referenceCode = generateReferenceCode();
    const booking = await storage.createBooking({
      referenceCode, userId: getRequestUserId(req.user), bookingType: "flight",
      flightData: b.flightData ?? { provider: "nuitee", offerId: b.offerId },
      passengerDetails: b.passengers, totalPrice: String(b.totalPrice ?? "0"), currency: "USD",
      status: "pending", contactEmail: String(b.contact.email), contactPhone: b.contact.phone ?? null,
      destination: b.flightData?.destinationCode ?? null, departureDate: b.flightData?.departureTime?.slice(0, 10) ?? null,
      provider: "nuitee", providerPrebookId: pay.prebookId, providerTransactionId: pay.transactionId,
      ticketStatus: "pending",
    } as any);
    return res.json({ bookingId: booking.id, referenceCode, clientSecret: pay.secretKey, publishableKey: pk, prebookId: pay.prebookId, transactionId: pay.transactionId, provider: "nuitee", testMode: g.mode === "test" });
  });

  app.post("/api/nuitee/flights/book", purchaseGate, async (req: any, res: any) => {
    const g = await gate(res); if (!g) return;
    const seller = await enforceSellerGate(req, res, { providerLive: g.chargesRealMoney }); if (!seller) return;
    const b = req.body ?? {};
    const booking = b.bookingId ? await storage.getBooking(String(b.bookingId)) : undefined;
    if (!booking || (booking as any).provider !== "nuitee") return res.status(404).json({ error: "Reserva não encontrada." });
    if ((booking as any).providerBookingId) return res.json({ bookingId: booking.id, referenceCode: booking.referenceCode, status: booking.status, alreadyBooked: true });
    const r = await N.nuiteeFlightBook({ prebookId: (booking as any).providerPrebookId, transactionId: (booking as any).providerTransactionId, clientReference: booking.referenceCode });
    if (r.status !== "ok") return fail(res, r); // retry chama só book, nunca recobra
    const ref = extractBookingRef(r.data);
    const confirmed = /confirm|ticket|issued/i.test(ref.status ?? "");
    await storage.updateBooking(booking.id, { providerBookingId: ref.bookingId, providerBookingReference: ref.reference, status: confirmed ? "confirmed" : "pending", ticketStatus: ref.ticketNumber ? "issued" : "pending", ticketNumber: ref.ticketNumber } as any);
    return res.json({ bookingId: booking.id, referenceCode: booking.referenceCode, status: confirmed ? "confirmed" : "pending" });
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
    return res.json({ bookingId: booking.id, referenceCode, clientSecret: pay.secretKey, publishableKey: pk, prebookId: pay.prebookId, transactionId: pay.transactionId, provider: "nuitee", testMode: g.mode === "test" });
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
    return res.json({ experiences: await normalizeNuiteeExperiences(r.data), testMode: g.mode === "test" });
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
    return res.json({ bookingId: booking.id, referenceCode, clientSecret: pay.secretKey, publishableKey: pk, prebookId: pay.prebookId, transactionId: pay.transactionId, expiresAt: pay.expiresAt, provider: "nuitee", testMode: g.mode === "test" });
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
